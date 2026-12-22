/*
 * app.js — mechanics.
 *
 * The rules that make it feel like real supplies:
 *  - Stickers are FIXED SIZE, flat on the page: no shadow, no tilt while
 *    dragging, no resizing, no duplicates, no popup edit bar.
 *  - Washi is FIXED WIDTH. Pull tabs on each end lengthen/shorten it.
 *    Overlapping tape darkens (CSS multiply blending).
 *  - Handles (pull tabs + rotation knob) show ONLY on the selected item.
 *    Tap empty page to deselect and they go away.
 *  - Pick up a pen and it asks: freehand draw, or text (large or small)?
 *    Words and strokes come out in that pen's color; highlighters are
 *    translucent. You can only write with what you were given.
 *  - Rotate by double-tap, corner knob, or two-finger twist.
 *  - Drag an item to the trash can to throw it away. Undo brings it back.
 *  - "Notebook so far" flips page by page — one day at a time, back
 *    toward January 1. No skipping; that's the cool part.
 *  - Supplies are poured out on the table (no tray/box — Alexis,
 *    2026-12-22): sticker sheet(s) at the bottom, washi ROLLS, pens,
 *    and the eraser tumbled on top at casual angles. Drag a supply
 *    around the pile to rummage/rearrange it; drag it onto the page
 *    to use it. A plain click on a pen (or the eraser) picks it up.
 *    The top controls are wordless desk objects (napkin + coffee =
 *    About, binder clip = Notebook, paper clip = Undo, post-it =
 *    Restart, pushpin = sounds) with tooltips.
 *  - Stickers are different sizes (supply `size`); sheets flex-wrap
 *    them, and a day may have 2–3 sheets (themes.js stickerSheets).
 *  - The eraser (same width as a highlighter) rubs out strokes,
 *    typed text, and highlight on today's page. Stickers/washi are
 *    physical objects — drag those to the trash instead.
 *  - "Notebook so far" shoves the supplies off to the left and the
 *    notebook takes the table; returning brings the pile back.
 *
 * Data shape (see supplies.js): SUPPLIES is the dictionary keyed by
 * numeric global id; DAYS (themes.js) lists id combinations per day.
 * This file resolves ids to supplies — the JOIN — and renders them.
 *
 * Testing tip: index.html?date=2026-12-24 pretends today is Dec 24, so
 * the 12/23–12/25 sets and page-flipping can be tried before their day.
 */
import { supplyById } from "./supplies.js";
import { dayForDate } from "./themes.js";
/* Desk sounds, synthesized in sounds.js (no audio files). */
import * as snd from "./sounds.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const suppliesEl = document.querySelector("#supplies");
const pageEl = document.querySelector("#page");
const trashEl = document.querySelector("#trash");
const penMenuEl = document.querySelector("#pen-menu");
const dateLabelEl = document.querySelector("#date-label");
const flipBackEl = document.querySelector("#flip-back");
const flipForwardEl = document.querySelector("#flip-forward");

/* ---------- Which day is "today"? (with a ?date= testing override) ---------- */
const params = new URLSearchParams(location.search);
const today = params.get("date") ? new Date(params.get("date") + "T12:00:00") : new Date();
today.setHours(12, 0, 0, 0); // noon, so DST never shifts the date under us

let viewing = new Date(today); // the date whose page is on the table
let notebookMode = false;      // true while flipping through past pages
let activePen = null;          // supply row of the pen currently "in hand"
let penMode = null;            // "draw" | "text-large" | "text-small"
let selected = null;           // the one placed item showing handles
const undoStack = [];          // snapshots of page HTML; simplest undo that works

/* Local calendar date (not UTC — toISOString would roll to tomorrow
   during a late-night page in Kentucky, and the server would rightly
   refuse the save). */
const isoDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const pageKey = (d) => `page-${isoDay(d)}`;
const isToday = (d) => isoDay(d) === isoDay(today);
const prettyDate = (d) =>
  d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

/* ---------- Build a day's supplies: the poured-out pile ----------
   The day lists ids; we look each one up in the dictionary. Then we
   tumble them into the case the way supplies actually live in a bag:
   sticker sheet flat at the BOTTOM, washi rolls and pens lying on
   top of it (and each other) at casual angles. Positions are seeded
   by supply id, so the jumble is stable for a given day's set rather
   than reshuffling on every render — but it still looks tossed in.
   Everything in the case is absolutely positioned in % so the same
   jumble works in the narrow desktop case and the wide phone tray. */
let caseZ = 10; // rummaging brings things to the top of the pile

/* Tiny seeded jitter: same id -> same casual angle/offset every time. */
const jitter = (id, salt, spread) => {
  const x = Math.sin(id * 127.1 + salt * 311.7) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2 * spread;
};

function tumble(el, leftPct, topPct, rotateDeg, z) {
  el.style.left = `${leftPct}%`;
  el.style.top = `${topPct}%`;
  el.style.zIndex = z;
  el.dataset.caseRotate = rotateDeg;
  el.style.transform = `rotate(${rotateDeg}deg)`;
}

function renderSupplies(date) {
  const day = dayForDate(date);
  suppliesEl.innerHTML = "";
  caseZ = 10;

  // 1) Sticker sheet(s) first: the bottom of the pile, everything
  //    else lands on top. A day lists either one flat `stickers`
  //    list (one sheet) or `stickerSheets: [[...], [...]]` for 2–3
  //    sheets (12/24 is the sample). Sheets are flex-wrap: stickers
  //    carry their own `size`, so big and small nestle together.
  //    Extra sheets peek out offset under the first, like a pack.
  const sheets = day.stickerSheets ?? [day.stickers ?? []];
  sheets.forEach((ids, sheetIndex) => {
    const sheet = document.createElement("div");
    sheet.className = "sticker-sheet";
    sheet.title = sheets.length > 1
      ? `Sticker sheet ${sheetIndex + 1} of ${sheets.length} — drag a sticker to the page`
      : "Sticker sheet — drag a sticker to the page";
    for (const id of ids) {
      const sticker = supplyById(id);
      if (!sticker) continue;
      const el = document.createElement("div");
      el.className = "supply sticker-supply";
      el.title = sticker.name;
      el.innerHTML = stickerArt(sticker);
      el.dataset.supplyId = id;
      // The sticker's own size, a touch smaller on the sheet than
      // on the page (die-cut border included in the width).
      el.style.width = `${Math.round((sticker.size ?? 84) * 0.78)}px`;
      sheet.appendChild(el);
    }
    suppliesEl.appendChild(sheet);
    tumble(sheet, 3 + sheetIndex * 7, 46,
           -2 + sheetIndex * 3.5 + jitter(ids[0] ?? 1, 1 + sheetIndex, 1.5),
           1 + sheetIndex);
    // Anchor to the bottom of the pile until someone drags it.
    sheet.style.top = "auto";
    sheet.style.bottom = `${3 + sheetIndex * 9}%`;
  });

  // 2) Washi rolls on top of the sheet, overlapping each other.
  //    In the case it's a ROLL (round, hole in the middle); it only
  //    becomes a strip of tape when you drag it onto the page.
  const rollSpots = [[2, 5], [34, 2], [58, 13], [16, 24], [46, 28]];
  day.washi.forEach((id, i) => {
    const tape = supplyById(id);
    if (!tape) return;
    const el = document.createElement("div");
    el.className = "supply washi-roll";
    el.title = `${tape.name} washi — drag to the page for tape, drag in the case to rummage`;
    el.style.background = tape.pattern;
    el.dataset.supplyId = id;
    suppliesEl.appendChild(el);
    const [x, y] = rollSpots[i % rollSpots.length];
    tumble(el, x + jitter(id, 2, 3), y + jitter(id, 3, 3),
           jitter(id, 4, 24), 3 + i);
  });

  // 3) Pens tumbled across the rolls and sheet, caps pointing
  //    every which way, like they fell out of a bag.
  const penSpots = [[2, 34], [12, 43], [0, 53], [16, 29], [4, 63], [20, 58], [8, 72]];
  // Pens and desk tools (the eraser) tumble together — they're all
  // things you pick up in your hand. The eraser is the same width
  // (height, lying down) as a highlighter, per Alexis.
  [...(day.pens ?? []), ...(day.tools ?? [])].forEach((id, i) => {
    const pen = supplyById(id);
    if (!pen) return;
    const el = document.createElement("div");
    el.className = pen.kind === "eraser" ? "supply pen eraser" : "supply pen";
    el.title = pen.kind === "eraser"
      ? "Eraser — click to pick up, then rub over strokes or words"
      : `${pen.name} — click to pick up, drag to rummage`;
    if (pen.kind !== "eraser") el.style.background = pen.color;
    el.dataset.supplyId = id;
    suppliesEl.appendChild(el);
    const [x, y] = penSpots[i % penSpots.length];
    // Some pens land cap-left, some cap-right (180° flip).
    const flip = jitter(id, 5, 1) > 0.25 ? 180 : 0;
    tumble(el, x + jitter(id, 6, 4), y + jitter(id, 7, 3),
           flip + jitter(id, 8, 16), 8 + i);
  });

  // The About page's prompt follows the day being viewed.
  document.querySelector("#about-prompt").textContent = day.prompt;
  dateLabelEl.textContent = notebookMode
    ? prettyDate(viewing)
    : `${prettyDate(today)} · ${day.name}`;
}

/* A sticker's art: inline SVG, or an image file (png/jpg/webp/…). */
function stickerArt(supply) {
  return supply.image
    ? `<img src="${supply.image}" alt="${supply.name}" draggable="false" />`
    : supply.svg;
}

/* ---------- Pages: load, save, flip ----------
   Two homes for a page, same shape ({ v: 1, html }):
   - Served by server/server.js and signed in via magic link: pages
     live in the database (GET /api/pages, PUT /api/pages/<today>).
     The server enforces the midnight lock; we just ask nicely.
   - Static (GitHub Pages) or signed out: localStorage, as before.
   Saving strips selection/handles — those are UI, not journal. */
let serverPages = null; // Map<'YYYY-MM-DD', html> when signed in, else null
let saveTimer = null;

async function initServerPages() {
  try {
    const res = await fetch("/api/pages");
    if (!res.ok) return; // static hosting / signed out: localStorage it is
    const { pages } = await res.json();
    serverPages = new Map(pages.map((p) => [p.date, p.page?.html || ""]));
  } catch { /* offline or file:// — localStorage fallback */ }
}

function loadPage(date) {
  pageEl.innerHTML = serverPages
    ? serverPages.get(isoDay(date)) || ""
    : localStorage.getItem(pageKey(date)) || "";
  select(null);
}
function savePage() {
  if (!isToday(viewing)) return; // past pages are read-only memories
  const clone = pageEl.cloneNode(true);
  clone.querySelectorAll(".handle").forEach((h) => h.remove());
  clone.querySelectorAll(".selected").forEach((el) => el.classList.remove("selected"));
  const html = clone.innerHTML;
  if (!serverPages) {
    localStorage.setItem(pageKey(viewing), html);
    return;
  }
  serverPages.set(isoDay(viewing), html);
  // Debounce: dragging fires many saves; the database wants the last one.
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fetch(`/api/pages/${isoDay(viewing)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ page: { v: 1, html } }),
    }).catch(() => { /* next save retries; page also lives in serverPages */ });
  }, 600);
}
function snapshot() {
  undoStack.push(pageEl.innerHTML);
  if (undoStack.length > 50) undoStack.shift();
}

/* Flip exactly one day. Back stops at January 1 of this year; forward
   stops at today. No skipping — you flip through your year by hand. */
function flip(days) {
  const next = new Date(viewing);
  next.setDate(next.getDate() + days);
  const jan1 = new Date(today.getFullYear(), 0, 1, 12);
  if (next < jan1 || next > today) return;
  viewing = next;
  loadPage(viewing);
  // Supplies stay shoved off the table while flipping (Alexis:
  // "as if you just shoved them to the left and opened your
  // notebook"). Only the date label + About prompt follow the day.
  const day = dayForDate(viewing);
  document.querySelector("#about-prompt").textContent = day.prompt;
  dateLabelEl.textContent = prettyDate(viewing);
  updateFlipButtons();
  snd.flip(); // paper whoosh
  // A little page-turn wiggle so flipping feels physical
  // (skipped entirely for reduced-motion).
  if (!reducedMotion) pageEl.animate(
    [{ transform: `rotateY(${days < 0 ? -6 : 6}deg)`, opacity: 0.6 },
     { transform: "rotateY(0deg)", opacity: 1 }],
    { duration: 220, easing: "ease-out" }
  );
}
function updateFlipButtons() {
  const jan1 = new Date(today.getFullYear(), 0, 1, 12);
  flipBackEl.disabled = viewing <= jan1;
  flipForwardEl.disabled = isToday(viewing);
}
flipBackEl.addEventListener("click", () => flip(-1));
flipForwardEl.addEventListener("click", () => flip(1));
document.addEventListener("keydown", (e) => {
  if (!notebookMode) return;
  if (e.key === "ArrowLeft") flip(-1);
  if (e.key === "ArrowRight") flip(1);
});

/* ---------- Selection: handles only on the selected item ---------- */
function select(el) {
  if (selected) {
    selected.classList.remove("selected");
    selected.querySelectorAll(".handle").forEach((h) => h.remove());
  }
  selected = el;
  if (selected && isToday(viewing)) addHandles(selected);
}

function addHandles(el) {
  el.classList.add("selected");
  if (el.classList.contains("washi")) {
    for (const side of ["left", "right"]) {
      const tab = document.createElement("div");
      tab.className = "handle";
      tab.style[side] = "-11px";
      tab.style.top = "3px";
      tab.addEventListener("pointerdown", (e) => pullTape(e, el, side));
      el.appendChild(tab);
    }
  }
  const knob = document.createElement("div");
  knob.className = "handle";
  knob.style.right = "-11px";
  knob.style.top = "-11px";
  knob.style.cursor = "grab";
  knob.title = "Drag to rotate";
  knob.addEventListener("pointerdown", (e) => rotateWithKnob(e, el));
  el.appendChild(knob);
}

/* ---------- Dragging supplies: rummage vs use ----------
   One gesture, two outcomes, decided by where you let go:
   - Let go INSIDE the pile area  -> the supply stays there, on top
     of the pile. That's rummaging: dig the gold pen out from under
     the washi rolls, park a sticker loose in the case for later.
   - Let go ON THE PAGE             -> use it, exactly as before:
     a washi roll becomes a strip of tape, a sticker peels off the
     sheet and lands flat. The roll/sheet stay in the case, so you
     can tear another strip / peel another sticker.
   Pens are the exception: the pen itself moves when you rummage,
   a plain click (no drag) picks it up, and dropping it on the page
   picks it up too. */
const pointIn = (el, e) => {
  const r = el.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right &&
         e.clientY >= r.top && e.clientY <= r.bottom;
};

/* Position a case item by % (so phone/desktop jumbles match),
   clamped so nothing can be lost outside the case. */
function casePlace(el, clientX, clientY, grabDX, grabDY) {
  const r = suppliesEl.getBoundingClientRect();
  const maxX = 100 - (el.offsetWidth / r.width) * 100;
  const maxY = 100 - (el.offsetHeight / r.height) * 100;
  el.style.left = `${Math.min(Math.max(((clientX - r.left - grabDX) / r.width) * 100, -4), Math.max(maxX, 0) + 4)}%`;
  el.style.top = `${Math.min(Math.max(((clientY - r.top - grabDY) / r.height) * 100, -2), Math.max(maxY, 0) + 2)}%`;
  el.style.bottom = "auto"; // dragged things position by top now
  el.style.zIndex = ++caseZ; // whatever you touched is on top now
}

/* Things you hold: pens/markers/highlighters draw or type; the
   eraser rubs out. All four move as themselves when rummaged and
   are picked up by a plain click. */
const isHandTool = (supply) =>
  ["pen", "marker", "highlighter", "eraser"].includes(supply.kind);

function startSupplyDrag(event, el, supply) {
  const startX = event.clientX, startY = event.clientY;
  const rect = el.getBoundingClientRect();
  const grabDX = event.clientX - rect.left;
  const grabDY = event.clientY - rect.top;
  const home = { left: el.style.left, top: el.style.top, z: el.style.zIndex };
  let moved = false, ghost = null;

  const makeGhost = () => {
    // Washi/stickers drag as a ghost so the roll/sheet stays put.
    ghost = document.createElement("div");
    ghost.className = supply.kind === "washi"
      ? "drag-ghost washi-roll" : "drag-ghost sticker-supply";
    if (supply.kind === "washi") ghost.style.background = supply.pattern;
    else {
      ghost.innerHTML = stickerArt(supply);
      ghost.style.width = `${supply.size ?? 84}px`; // its real size
    }
    document.body.appendChild(ghost);
    if (supply.kind === "washi") snd.tear(); else snd.peel();
  };

  const move = (e) => {
    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
    if (!moved) {
      moved = true;
      el.classList.add("rummaging");
      if (isHandTool(supply)) { el.style.zIndex = ++caseZ; snd.tick(); }
      else makeGhost();
    }
    if (isHandTool(supply)) {
      // The pen/eraser itself follows your hand around the pile.
      const r = suppliesEl.getBoundingClientRect();
      el.style.left = `${((e.clientX - r.left - grabDX) / r.width) * 100}%`;
      el.style.top = `${((e.clientY - r.top - grabDY) / r.height) * 100}%`;
    } else if (ghost) {
      // A washi roll morphs into a strip of tape over the page,
      // and back into a roll over the case. Honest object, both ways.
      if (supply.kind === "washi") {
        const onPage = pointIn(pageEl, e);
        ghost.className = `drag-ghost ${onPage ? "washi-strip-ghost" : "washi-roll"}`;
        ghost.style.background = supply.pattern;
      }
      ghost.style.left = `${e.clientX - ghost.offsetWidth / 2}px`;
      ghost.style.top = `${e.clientY - ghost.offsetHeight / 2}px`;
    }
  };

  const up = (e) => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    el.classList.remove("rummaging");
    ghost?.remove();

    if (!moved) { // a plain click
      if (isHandTool(supply)) pickUpPen(supply, el, e);
      return;
    }
    if (isHandTool(supply)) {
      if (pointIn(suppliesEl, e)) { casePlace(el, e.clientX, e.clientY, grabDX, grabDY); snd.tick(); }
      else { // dropped on the page (or the desk): pen goes home, in hand
        el.style.left = home.left; el.style.top = home.top; el.style.zIndex = home.z;
        if (pointIn(pageEl, e)) pickUpPen(supply, el, e);
      }
      return;
    }
    if (pointIn(pageEl, e) && isToday(viewing)) {
      // Use it: tear the tape / peel the sticker onto the page.
      snapshot();
      const placed = makePlaced(supply);
      const r = pageEl.getBoundingClientRect();
      placed.style.left = `${e.clientX - r.left - placed.offsetWidth / 2}px`;
      placed.style.top = `${e.clientY - r.top - placed.offsetHeight / 2}px`;
      select(placed);
      snd.place();
      savePage();
    } else if (pointIn(suppliesEl, e)) {
      // Rummage: it stays in the case, on top of the pile. A sticker
      // parked loose leaves the sheet and lives in the case until
      // you drag it to the page (or back over the sheet — it just
      // rests on top, like a real loose sticker would).
      if (supply.kind === "sticker" && el.parentElement !== suppliesEl) {
        el.classList.add("loose-sticker");
        el.style.width = `${Math.round((supply.size ?? 84) * 0.78)}px`;
        suppliesEl.appendChild(el);
      }
      casePlace(el, e.clientX, e.clientY, grabDX, grabDY);
      snd.tick();
    }
    // Dropped anywhere else: ghost vanishes, supply never left home.
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

/* Dragging the sticker sheet itself (by its backing paper, not a
   sticker) slides it around under the pile. */
function startSheetDrag(event, sheet) {
  const rect = sheet.getBoundingClientRect();
  const grabDX = event.clientX - rect.left;
  const grabDY = event.clientY - rect.top;
  const move = (e) => casePlace(sheet, e.clientX, e.clientY, grabDX, grabDY);
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    snd.tick();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

/* ---------- Dragging placed items on the page ---------- */
document.addEventListener("pointerdown", (event) => {
  if (notebookMode) return; // flipping = looking; supplies are shoved away
  if (event.target.closest("#pen-menu, #tabs, #trash, .flip")) return;
  // Eraser in hand + press on the page = rub out, whatever is under
  // your hand (strokes and words, not stickers/washi).
  if (activePen?.kind === "eraser" && penMode === "erase" &&
      isToday(viewing) && pointIn(pageEl, event) &&
      !event.target.closest("#supplies")) {
    startErase(event);
    return;
  }

  const supplyEl = event.target.closest(".supply[data-supply-id]");
  const sheetEl = event.target.closest(".sticker-sheet");
  const placed = event.target.closest(".placed:not(.drawing)");

  if (supplyEl) {
    const supply = supplyById(Number(supplyEl.dataset.supplyId));
    if (supply) startSupplyDrag(event, supplyEl, supply);
  } else if (sheetEl) {
    startSheetDrag(event, sheetEl);
  } else if (placed) {
    startDrag(event, placed);
  } else if (event.target === pageEl) {
    select(null);
    if (activePen && penMode) usePen(event);
  }
});

function makePlaced(supply) {
  const el = document.createElement("div");
  el.dataset.supplyId = supply.id;
  if (supply.kind === "washi") {
    el.className = "placed washi";
    el.style.background = supply.pattern;
    el.style.width = "160px"; // length changes; width never does
  } else {
    el.className = "placed sticker";
    el.innerHTML = stickerArt(supply);
    el.style.width = `${supply.size ?? 84}px`; // given size, fixed
  }
  pageEl.appendChild(el);
  return el;
}

function startDrag(event, el) {
  snapshot();
  select(el);
  el.style.zIndex = Date.now() % 100000;
  // Remember where on the item you grabbed it, so it doesn't jump.
  const rect = el.getBoundingClientRect();
  const grabDX = event.clientX - rect.left;
  const grabDY = event.clientY - rect.top;
  let moved = false;

  const move = (e) => {
    moved = true;
    const r = pageEl.getBoundingClientRect();
    el.style.left = `${e.clientX - r.left - grabDX}px`;
    el.style.top = `${e.clientY - r.top - grabDY}px`;
    trashEl.classList.toggle("over", overTrash(e));
  };
  const up = (e) => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    trashEl.classList.remove("over");
    if (overTrash(e)) {
      el.remove();          // into the trash can it goes
      selected = null;
      snd.crumple();
    } else if (moved) {
      snd.place();          // landing flat on the paper
    } else if (!moved) {
      undoStack.pop();      // a plain tap to select isn't an undoable edit
    }
    savePage();
  };
  // Place new items under the finger right away, centered on the grab.
  if (!el.style.left) {
    const r = pageEl.getBoundingClientRect();
    el.style.left = `${event.clientX - r.left - el.offsetWidth / 2}px`;
    el.style.top = `${event.clientY - r.top - el.offsetHeight / 2}px`;
  }
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

function overTrash(event) {
  const r = trashEl.getBoundingClientRect();
  return event.clientX >= r.left && event.clientX <= r.right &&
         event.clientY >= r.top && event.clientY <= r.bottom;
}

/* ---------- Washi pull tabs + rotation ---------- */
function pullTape(event, el, side) {
  event.stopPropagation();
  snd.tear(); // stretching tape off the roll
  snapshot();
  const startX = event.clientX, startW = el.offsetWidth, startL = el.offsetLeft;
  const move = (e) => {
    const dx = e.clientX - startX;
    if (side === "right") {
      el.style.width = `${Math.max(40, startW + dx)}px`;
    } else {
      el.style.width = `${Math.max(40, startW - dx)}px`;
      el.style.left = `${startL + dx}px`;
    }
  };
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    savePage();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

function setRotation(el, deg) {
  el.dataset.rotation = deg;
  el.style.transform = `rotate(${deg}deg)`;
}
function rotateWithKnob(event, el) {
  event.stopPropagation();
  snapshot();
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const move = (e) => {
    const deg = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI + 45;
    setRotation(el, Math.round(deg));
  };
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    savePage();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

/* Double-tap a placed item to nudge it 15°. */
pageEl.addEventListener("dblclick", (event) => {
  const el = event.target.closest(".placed:not(.drawing)");
  if (!el || !isToday(viewing)) return;
  snapshot();
  setRotation(el, (Number(el.dataset.rotation || 0) + 15) % 360);
  savePage();
});

/* Two-finger twist on a placed item rotates it, like turning a real
   sticker with your fingertips. Track both pointers; the change in the
   angle between them is the rotation. */
const twistPointers = new Map();
pageEl.addEventListener("pointerdown", (event) => {
  const el = event.target.closest(".placed:not(.drawing)");
  if (el) twistPointers.set(event.pointerId, { el, x: event.clientX, y: event.clientY });
});
pageEl.addEventListener("pointermove", (event) => {
  const p = twistPointers.get(event.pointerId);
  if (!p) return;
  p.x = event.clientX; p.y = event.clientY;
  const [a, b] = [...twistPointers.values()];
  if (a && b && a.el === b.el) {
    const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    if (a.el.dataset.twistAngle !== undefined) {
      const delta = angle - Number(a.el.dataset.twistAngle);
      setRotation(a.el, Math.round(Number(a.el.dataset.rotation || 0) + delta));
    }
    a.el.dataset.twistAngle = angle;
  }
});
const endTwist = (event) => {
  const p = twistPointers.get(event.pointerId);
  if (p) { delete p.el.dataset.twistAngle; savePage(); }
  twistPointers.delete(event.pointerId);
};
pageEl.addEventListener("pointerup", endTwist);
pageEl.addEventListener("pointercancel", endTwist);

/* ---------- Pens: pick up → choose draw or text → use it ----------
   Clicking a pen opens the little menu. Choosing a mode arms the pen;
   then tap/drag on the page. Everything comes out in the pen's color. */
function pickUpPen(pen, el, event) {
  snd.tick(); // pen lifted off the desk
  activePen = pen;
  penMode = null;
  document.querySelectorAll(".pen").forEach((p) => {
    p.classList.remove("picked-up");
    p.style.transform = `rotate(${p.dataset.caseRotate || 0}deg)`;
  });
  el.classList.add("picked-up");
  el.style.zIndex = ++caseZ;
  el.style.transform = `rotate(${el.dataset.caseRotate || 0}deg) scale(1.05)`;
  if (pen.kind === "eraser") {
    // No menu: an eraser only does one thing. Rub over the page.
    penMode = "erase";
    penMenuEl.hidden = true;
    pageEl.classList.add("erasing");
    return;
  }
  pageEl.classList.remove("erasing");
  penMenuEl.hidden = false;
  penMenuEl.style.left = `${Math.min(event.clientX, innerWidth - 340)}px`;
  penMenuEl.style.top = `${event.clientY + 18}px`;
}
penMenuEl.addEventListener("click", (event) => {
  const btn = event.target.closest("[data-pen-mode]");
  if (!btn) return;
  snd.tick();
  penMode = btn.dataset.penMode;   // "draw" | "text-large" | "text-small"
  penMenuEl.hidden = true;
});

function usePen(event) {
  if (penMode === "erase") startErase(event);
  else if (penMode === "draw") startStroke(event);
  else placeText(event, penMode === "text-large" ? 42 : 26);
}

/* Freehand ink: an SVG path over the page, smoothed with quadratic
   curves through midpoints so it feels like a pen, not a mouse trail.
   Stroke width/opacity come from the tool: pen thin, marker bold,
   highlighter wide and translucent. */
function startStroke(event) {
  snd.scratchStart(activePen.kind); // pen touches paper
  snapshot();
  const r = pageEl.getBoundingClientRect();
  const widths = { pen: 3, marker: 8, highlighter: 20 };
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "placed drawing");
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", "100%");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", activePen.color);
  path.setAttribute("stroke-width", widths[activePen.kind] ?? 3);
  path.setAttribute("stroke-linecap", "round");
  path.setAttribute("stroke-linejoin", "round");
  if (activePen.kind === "highlighter") path.setAttribute("style", "mix-blend-mode:multiply");
  svg.appendChild(path);
  pageEl.appendChild(svg);

  let points = [{ x: event.clientX - r.left, y: event.clientY - r.top }];
  let lastT = performance.now(), lastX = event.clientX, lastY = event.clientY;
  const draw = () => {
    if (points.length < 2) {
      path.setAttribute("d", `M ${points[0].x} ${points[0].y} l 0.1 0`);
      return;
    }
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      d += ` Q ${points[i].x} ${points[i].y} ${midX} ${midY}`;
    }
    d += ` L ${points[points.length - 1].x} ${points[points.length - 1].y}`;
    path.setAttribute("d", d);
  };
  draw();
  const move = (e) => {
    points.push({ x: e.clientX - r.left, y: e.clientY - r.top });
    draw();
    // Scritch volume follows pen speed; a resting pen is silent.
    const now = performance.now();
    const dist = Math.hypot(e.clientX - lastX, e.clientY - lastY);
    snd.scratchMove(dist / Math.max(1, now - lastT) * 1000);
    lastT = now; lastX = e.clientX; lastY = e.clientY;
  };
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    snd.scratchStop(); // pen lifts
    savePage();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

/* Typed words, in the pen's color, in handwriting, large or small.
   With a highlighter, the words get a translucent swipe behind them.
   No emojis: a pen can't draw one, so typed text strips them out —
   words stay ink (Alexis, 2026-12-22). */
function placeText(event, fontSize) {
  const raw = prompt(`Write with your ${activePen.name}:`);
  const text = raw?.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "").replace(/\s+/g, " ").trim();
  if (!text) return;
  snapshot();
  const el = document.createElement("div");
  el.className = "placed text";
  el.textContent = text;
  el.style.fontSize = `${fontSize}px`;
  if (activePen.kind === "highlighter") {
    el.classList.add("highlighted");
    el.style.background = activePen.color;
    el.style.color = "#1a1a1a";
  } else {
    el.style.color = activePen.color;
  }
  pageEl.appendChild(el);
  const r = pageEl.getBoundingClientRect();
  el.style.left = `${event.clientX - r.left}px`;
  el.style.top = `${event.clientY - r.top - fontSize / 2}px`;
  select(el);
  snd.place();
  savePage();
}

/* ---------- The eraser: rub out strokes, words, highlight ----------
   Same width as a highlighter (20px), so the rub radius is ~18px.
   What it lifts: freehand strokes (pen/marker/highlighter — the
   stroke is split and only the rubbed-out stretch disappears),
   typed text, and highlighted text (the whole word-block goes;
   erasing half a typed word isn't a thing a real eraser does to
   typed letters either). What it does NOT lift: stickers and washi
   — those are physical, drag them to the trash. One snapshot per
   rub, so Undo brings the whole rub back.
   Limit: strokes are resampled from the saved path, so a heavily
   erased stroke's remaining curves get slightly more polygonal.
   At journal scale, nobody will ever notice. */
const ERASER_RADIUS = 18;

function eraseAt(clientX, clientY) {
  const r = pageEl.getBoundingClientRect();
  const x = clientX - r.left, y = clientY - r.top;
  let changed = false;

  // Typed words (incl. highlighted): whole block if the eraser
  // circle touches its box.
  pageEl.querySelectorAll(".placed.text").forEach((el) => {
    const b = el.getBoundingClientRect();
    const nx = Math.max(b.left, Math.min(clientX, b.right));
    const ny = Math.max(b.top, Math.min(clientY, b.bottom));
    if (Math.hypot(clientX - nx, clientY - ny) <= ERASER_RADIUS) {
      el.remove();
      if (selected === el) selected = null;
      changed = true;
    }
  });

  // Strokes: sample each path, keep the runs outside the circle.
  pageEl.querySelectorAll(".placed.drawing").forEach((svg) => {
    [...svg.querySelectorAll("path")].forEach((path) => {
      const len = path.getTotalLength?.() ?? 0;
      if (!len) return;
      const step = 4;
      const runs = [];
      let run = [];
      for (let d = 0; d <= len; d += step) {
        const pt = path.getPointAtLength(d);
        if (Math.hypot(pt.x - x, pt.y - y) > ERASER_RADIUS) run.push(pt);
        else if (run.length) { runs.push(run); run = []; }
      }
      if (run.length) runs.push(run);
      const kept = runs.reduce((n, runPts) => n + runPts.length, 0);
      const total = Math.floor(len / step) + 1;
      if (kept === total) return; // eraser never touched this stroke
      changed = true;
      const attrs = [...path.attributes]
        .filter((a) => a.name !== "d")
        .map((a) => [a.name, a.value]);
      path.remove();
      for (const runPts of runs) {
        if (runPts.length < 2) continue; // a lone dot of ink: gone
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        for (const [name, value] of attrs) p.setAttribute(name, value);
        p.setAttribute("d",
          runPts.map((pt, i) => `${i ? "L" : "M"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(" "));
        svg.appendChild(p);
      }
    });
    if (!svg.querySelector("path")) svg.remove(); // fully erased
  });
  return changed;
}

function startErase(event) {
  snapshot();
  snd.scratchStart("eraser"); // soft rubber-on-paper hush (sounds.js)
  let changed = eraseAt(event.clientX, event.clientY);
  let last = { x: event.clientX, y: event.clientY };
  let lastT = performance.now();
  const move = (e) => {
    // Erase along the segment, not just at samples, so a fast rub
    // doesn't leave dotted survivors between pointer events.
    const dist = Math.hypot(e.clientX - last.x, e.clientY - last.y);
    const steps = Math.max(1, Math.ceil(dist / (ERASER_RADIUS / 2)));
    for (let i = 1; i <= steps; i++) {
      changed = eraseAt(
        last.x + (e.clientX - last.x) * (i / steps),
        last.y + (e.clientY - last.y) * (i / steps)) || changed;
    }
    const now = performance.now();
    snd.scratchMove(dist / Math.max(1, now - lastT) * 1000);
    last = { x: e.clientX, y: e.clientY };
    lastT = now;
  };
  const up = () => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    snd.scratchStop();
    if (!changed) undoStack.pop(); // rubbed blank paper: nothing to undo
    else savePage();
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

/* ---------- Desk objects: paper clip / napkin / binder clip / post-it ---------- */
document.querySelector("#tab-undo").addEventListener("click", () => {
  snd.tick();
  const prev = undoStack.pop();
  if (prev !== undefined && isToday(viewing)) {
    pageEl.innerHTML = prev;
    select(null);
    savePage();
  }
});
document.querySelector("#tab-about").addEventListener("click", () => {
  snd.tick();
  document.querySelector("#about").showModal();
});
document.querySelector("#tab-notebook").addEventListener("click", (e) => {
  snd.tick();
  notebookMode = !notebookMode;
  flipBackEl.hidden = flipForwardEl.hidden = !notebookMode;
  const label = notebookMode ? "Back to today" : "Notebook so far";
  e.currentTarget.dataset.tip = label;
  e.currentTarget.title = label;
  e.currentTarget.setAttribute("aria-label", label);
  e.currentTarget.setAttribute("aria-pressed", String(notebookMode));
  e.currentTarget.classList.toggle("active", notebookMode);
  // Shove the supplies off to the left and open the notebook; the
  // page takes the table. Coming back restores today's pile.
  document.body.classList.toggle("notebook-open", notebookMode);
  if (!notebookMode) viewing = new Date(today);
  loadPage(viewing);
  if (!notebookMode) renderSupplies(viewing);
  else dateLabelEl.textContent = prettyDate(viewing);
  updateFlipButtons();
});
document.querySelector("#tab-restart").addEventListener("click", (e) => {
  const btn = e.currentTarget;
  if (btn.dataset.armed) {
    snd.crumple(); // whole page, balled up (Undo still saves you)
    snapshot();
    pageEl.innerHTML = "";
    select(null);
    savePage();
    delete btn.dataset.armed;
    btn.classList.remove("armed");
    btn.dataset.tip = btn.title = "Restart page";
    btn.setAttribute("aria-label", "Restart page");
  } else {
    btn.dataset.armed = "1"; // tap once to arm, again to clear (Undo saves you)
    btn.classList.add("armed"); // CSS scribbles "sure?" on the post-it
    btn.dataset.tip = btn.title = "Really restart?";
    btn.setAttribute("aria-label", "Really restart? Tap again to clear the page");
    setTimeout(() => {
      delete btn.dataset.armed;
      btn.classList.remove("armed");
      btn.dataset.tip = btn.title = "Restart page";
      btn.setAttribute("aria-label", "Restart page");
    }, 3000);
  }
});

/* ---------- Sound toggle: a pushpin, choice remembered ---------- */
const soundToggleEl = document.querySelector("#sound-toggle");
function paintSoundToggle() {
  const on = !snd.isMuted();
  soundToggleEl.classList.toggle("muted", !on); // CSS swaps arcs for a slash
  soundToggleEl.dataset.tip = on ? "Desk sounds on" : "Desk sounds off";
  soundToggleEl.title = soundToggleEl.dataset.tip;
  soundToggleEl.setAttribute("aria-pressed", String(on));
}
soundToggleEl.addEventListener("click", () => {
  snd.setMuted(!snd.isMuted());
  paintSoundToggle();
  if (!snd.isMuted()) snd.tick(); // a little confirmation chirp
});
paintSoundToggle();

/* ---------- First paint ----------
   Ask the server for saved pages first (instant 401/404 when static),
   then paint. Either way the table looks the same. */
await initServerPages();
loadPage(viewing);
renderSupplies(viewing);
