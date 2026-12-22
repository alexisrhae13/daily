/*
 * app.js — mechanics.
 *
 * The rules that make it feel like real supplies:
 *  - Stickers peel off the sheet (lift + tilt while dragging) and are
 *    FIXED SIZE. No resizing, no duplicates, no popup edit bar.
 *  - Washi is FIXED WIDTH. Pull tabs on each end lengthen/shorten it.
 *    Overlapping tape darkens (CSS multiply blending).
 *  - Pick up a pen first, then draw freehand OR tap to type — words come
 *    out in that pen's color. Highlighters leave a translucent swipe.
 *  - Rotate by double-tap, corner knob, or two-finger twist.
 *  - Drag an item off the page to remove it. Undo brings anything back.
 *  - "Notebook so far" flips page by page back to January 1. No skipping.
 */
import { themeForToday } from "./themes.js";
import { STICKERS } from "./stickers.js";

const theme = themeForToday();
const suppliesEl = document.querySelector("#supplies");
const pageEl = document.querySelector("#page");
const undoStack = [];           // snapshots of page HTML, simplest undo that works
let activePen = null;           // the pen currently "in hand"
let mode = "draw";              // "draw" | "type", chosen after picking up a pen

/* ---------- Build today's supplies (left side of the table) ---------- */
function addSupply(el) { suppliesEl.appendChild(el); return el; }

for (const tape of theme.washi) {
  const el = document.createElement("div");
  el.className = "supply washi-strip";
  el.title = tape.name;
  el.style.background = tape.pattern;
  el.dataset.kind = "washi";
  el.dataset.pattern = tape.pattern;
  addSupply(el);
}

for (const pen of theme.pens) {
  const el = document.createElement("div");
  el.className = "supply pen";
  el.title = pen.name;
  el.style.background = pen.color;
  el.addEventListener("click", () => pickUpPen(pen, el));
  addSupply(el);
}

const sheet = document.createElement("div");
sheet.className = "sticker-sheet";
for (const id of theme.stickerIds) {
  const sticker = STICKERS[id];
  const el = document.createElement("div");
  el.className = "supply";
  el.title = sticker.name;
  el.innerHTML = sticker.svg;
  el.dataset.kind = "sticker";
  el.dataset.stickerId = id;
  sheet.appendChild(el);
}
addSupply(sheet);

/* ---------- Dragging: peel, carry, place ---------- */
// Pointer Events unify mouse + touch + Apple Pencil.
document.addEventListener("pointerdown", (event) => {
  const supply = event.target.closest(".supply[data-kind]");
  const placed = event.target.closest(".placed");
  if (supply) startDrag(event, makePlaced(supply), true);
  else if (placed) startDrag(event, placed, false);
  else if (activePen && event.target === pageEl) usePen(event);
});

function makePlaced(supply) {
  const el = document.createElement("div");
  el.className = `placed ${supply.dataset.kind}`;
  if (supply.dataset.kind === "washi") {
    el.style.background = supply.dataset.pattern;
    el.style.width = "160px";               // length changes; width never does
  } else {
    el.innerHTML = STICKERS[supply.dataset.stickerId].svg;
  }
  pageEl.appendChild(el);
  return el;
}

function startDrag(event, el, isNew) {
  snapshot();
  el.style.transform = "rotate(-4deg) scale(1.06)";   // the peel lift
  el.style.zIndex = Date.now() % 100000;
  const move = (e) => positionAt(el, e);
  const up = (e) => {
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    el.style.transform = el.dataset.rotation ? `rotate(${el.dataset.rotation}deg)` : "";
    if (!insidePage(e)) el.remove();                  // drag off = throw away
    else addHandles(el);
    save();
  };
  positionAt(el, event);
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

function positionAt(el, event) {
  const r = pageEl.getBoundingClientRect();
  el.style.left = `${event.clientX - r.left - el.offsetWidth / 2}px`;
  el.style.top = `${event.clientY - r.top - el.offsetHeight / 2}px`;
}
function insidePage(event) {
  const r = pageEl.getBoundingClientRect();
  return event.clientX >= r.left && event.clientX <= r.right &&
         event.clientY >= r.top && event.clientY <= r.bottom;
}

/* ---------- Handles: washi pull tabs + rotation knob (no popup bar) ---------- */
function addHandles(el) {
  el.querySelectorAll(".handle").forEach(h => h.remove());
  if (el.classList.contains("washi")) {
    for (const side of ["left", "right"]) {
      const tab = document.createElement("div");
      tab.className = "handle";
      tab.style[side] = "-11px"; tab.style.top = "3px";
      tab.addEventListener("pointerdown", (e) => pullTape(e, el, side));
      el.appendChild(tab);
    }
  }
  const knob = document.createElement("div");
  knob.className = "handle";
  knob.style.right = "-11px"; knob.style.top = "-11px"; knob.style.cursor = "grab";
  knob.addEventListener("pointerdown", (e) => rotateWithKnob(e, el));
  el.appendChild(knob);
  el.addEventListener("dblclick", () => rotateBy(el, 15));  // double-tap rotate
}

function pullTape(event, el, side) {
  event.stopPropagation(); snapshot();
  const startX = event.clientX, startW = el.offsetWidth, startL = el.offsetLeft;
  const move = (e) => {
    const dx = e.clientX - startX;
    if (side === "right") el.style.width = `${Math.max(40, startW + dx)}px`;
    else { el.style.width = `${Math.max(40, startW - dx)}px`; el.style.left = `${startL + dx}px`; }
  };
  const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); save(); };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}

function rotateBy(el, deg) {
  const next = (Number(el.dataset.rotation || 0) + deg) % 360;
  el.dataset.rotation = next;
  el.style.transform = `rotate(${next}deg)`;
  save();
}
function rotateWithKnob(event, el) {
  event.stopPropagation(); snapshot();
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const move = (e) => {
    const deg = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI + 45;
    el.dataset.rotation = deg; el.style.transform = `rotate(${deg}deg)`;
  };
  const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); save(); };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
}
// Two-finger twist: track two pointers on the page and rotate the top item.
// (Implemented in the prototype; port the gesture math here.)

/* ---------- Pens: pick up, then draw or type in that color ---------- */
function pickUpPen(pen, el) {
  activePen = pen;
  document.querySelectorAll(".pen").forEach(p => p.style.outline = "");
  el.style.outline = "3px solid #fff";
  // TODO: show the small draw/type toggle near the pen.
}
function usePen(event) {
  if (mode === "type") {
    const text = prompt("Write with your " + activePen.name + ":");
    if (!text) return;
    snapshot();
    const el = document.createElement("div");
    el.className = "placed";
    el.textContent = text;
    el.style.color = activePen.color;
    el.style.fontSize = "28px";             // two sizes only — see toggle
    pageEl.appendChild(el);
    positionAt(el, event); addHandles(el); save();
  }
  // draw mode: freehand strokes on a canvas layer (prototype has this;
  // port stroke smoothing here so lines feel like ink, not mouse trails).
}

/* ---------- Tabs: Undo / About / Notebook so far / Restart ---------- */
function snapshot() { undoStack.push(pageEl.innerHTML); }
document.querySelector("#tab-undo").addEventListener("click", () => {
  const prev = undoStack.pop();
  if (prev !== undefined) { pageEl.innerHTML = prev; save(); }
});
document.querySelector("#tab-about").addEventListener("click", () => {
  const d = document.querySelector("#about");
  d.innerHTML = `<h2>${theme.name}</h2><p>${theme.prompt}</p>
    <p>All the art supplies you can't afford or don't want to store.</p>
    <form method="dialog"><button>Close</button></form>`;
  d.showModal();
});
document.querySelector("#tab-restart").addEventListener("click", (e) => {
  if (e.target.dataset.armed) { snapshot(); pageEl.innerHTML = ""; save(); delete e.target.dataset.armed; }
  else e.target.dataset.armed = "1";        // tap once to arm, again to clear
});
document.querySelector("#tab-notebook").addEventListener("click", () => {
  // Flip through saved pages one at a time, back to January 1. No skipping —
  // that's the cool part. (Prototype implements swipe/edge-tap/arrow keys.)
});

/* ---------- Saving: one page per day, archived ---------- */
const todayKey = `page-${new Date().toISOString().slice(0, 10)}`;
function save() { localStorage.setItem(todayKey, pageEl.innerHTML); }
pageEl.innerHTML = localStorage.getItem(todayKey) || "";
