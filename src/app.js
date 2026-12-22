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

/* ---------- Build a day's supplies (left side of the table) ----------
   The day lists ids; we look each one up in the dictionary. Washi and
   pens render as themselves; stickers go on one sheet, like real life. */
function renderSupplies(date) {
  const day = dayForDate(date);
  suppliesEl.innerHTML = "";

  for (const id of day.washi) {
    const tape = supplyById(id);
    if (!tape) continue; // a bad id shouldn't break the whole day
    const el = document.createElement("div");
    el.className = "supply washi-strip";
    el.title = tape.name;
    el.style.background = tape.pattern;
    el.dataset.supplyId = id;
    suppliesEl.appendChild(el);
  }

  for (const id of day.pens) {
    const pen = supplyById(id);
    if (!pen) continue;
    const el = document.createElement("div");
    el.className = "supply pen";
    el.title = pen.name;
    el.style.background = pen.color;
    el.dataset.supplyId = id;
    el.addEventListener("click", (e) => pickUpPen(pen, el, e));
    suppliesEl.appendChild(el);
  }

  const sheet = document.createElement("div");
  sheet.className = "sticker-sheet";
  for (const id of day.stickers) {
    const sticker = supplyById(id);
    if (!sticker) continue;
    const el = document.createElement("div");
    el.className = "supply";
    el.title = sticker.name;
    el.innerHTML = stickerArt(sticker);
    el.dataset.supplyId = id;
    sheet.appendChild(el);
  }
  suppliesEl.appendChild(sheet);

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
  renderSupplies(viewing); // that day's set sits on the table, for the glimpse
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

/* ---------- Dragging: carry and place (flat — no tilt, no shadow) ---------- */
document.addEventListener("pointerdown", (event) => {
  if (notebookMode && !isToday(viewing)) return; // flipping = looking, not editing
  if (event.target.closest("#pen-menu, #tabs, #trash, .flip")) return;

  const supplyEl = event.target.closest(".supply[data-supply-id]");
  const placed = event.target.closest(".placed:not(.drawing)");

  if (supplyEl && !supplyEl.classList.contains("pen")) {
    const supply = supplyById(Number(supplyEl.dataset.supplyId));
    if (supply) {
      // The sound of taking it off the sheet / off the roll.
      if (supply.kind === "washi") snd.tear(); else snd.peel();
      startDrag(event, makePlaced(supply));
    }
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
  document.querySelectorAll(".pen").forEach((p) => p.classList.remove("picked-up"));
  el.classList.add("picked-up");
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
  if (penMode === "draw") startStroke(event);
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

/* ---------- Tabs: Undo / About / Notebook so far / Restart ---------- */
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
  e.currentTarget.textContent = notebookMode ? "Back to today" : "Notebook so far";
  if (!notebookMode) viewing = new Date(today);
  loadPage(viewing);
  renderSupplies(viewing);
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
    btn.textContent = "Restart page";
  } else {
    btn.dataset.armed = "1"; // tap once to arm, again to clear (Undo saves you)
    btn.classList.add("armed");
    btn.textContent = "Really restart?";
    setTimeout(() => {
      delete btn.dataset.armed;
      btn.classList.remove("armed");
      btn.textContent = "Restart page";
    }, 3000);
  }
});

/* ---------- Sound toggle: a pinned note, choice remembered ---------- */
const soundToggleEl = document.querySelector("#sound-toggle");
function paintSoundToggle() {
  const on = !snd.isMuted();
  soundToggleEl.textContent = on ? "sounds on" : "sounds off";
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
