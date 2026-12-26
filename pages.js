// PDF & Image Toolbox: the Pages screen, for rotating, deleting and moving the pages of a PDF. pdf-work.js makes
// the new PDF, pdf-pictures.js draws the pages, and one-file.js has the file, the messages and the
// buttons, the same as in Split.
//
// 1. Order      moving pages, as plain lists
// 2. Changes    what the user did so far, and undoing it
// 3. Pages      one sheet for each page
// 4. Pictures   what is on the sheets
// 5. Selecting  with the mouse, a finger or the keyboard
// 6. Dragging   moving pages by hand
// 7. Tools      the buttons under the pages
// 8. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;

  // ---------------------------------------------------------------------------
  // 1. Order. Pages are known by the number they have in the original.
  // ---------------------------------------------------------------------------

  // Puts the selected pages together, so that the first of them is at this place (from 0).
  function movePages(order, selected, place) {
    const others = order.filter(function (number) { return !selected.has(number); });
    const at = Math.max(0, Math.min(place, others.length));
    return [...others.slice(0, at), ...order.filter(function (number) { return selected.has(number); }), ...others.slice(at)];
  }

  // Where the selected pages are: { first, last, together }, or null when there are none.
  function findSelected(order, selected) {
    const places = order.flatMap(function (number, i) { return selected.has(number) ? [i] : []; });
    if (!places.length) return null;
    const first = places[0], last = places[places.length - 1];
    return { first, last, together: last - first + 1 === places.length };
  }

  // How a sheet fits in its cell, which is 1 wide and "tall" high. Gives the part of the cell it takes, upright and
  // turned on its side, as [width, height], and how much larger or smaller it must be for that.
  function fitSheet({ width, height }, tall) {
    const upright = Math.min(1 / width, tall / height);
    const sideways = Math.min(1 / height, tall / width);
    return {
      upright: [width * upright, height * upright / tall],
      sideways: [height * sideways, width * sideways / tall],
      scale: sideways / upright,
    };
  }

  // For tests.js. tests.html has no Pages screen, so nothing starts there.
  Object.assign(App, { movePages, findSelected, fitSheet });
  if (!document.getElementById("pages-form")) return;

  const { make, makeIcon, plainDigits, sizeText, baseName } = App.shared;
  const find = function (name) { return document.getElementById("pages-" + name); };
  const strip = find("strip"), grid = find("grid"), bar = find("bar"), sum = find("sum");
  const allButton = find("all"), undoButton = find("undo"), place = find("place");
  const buttons = { left: find("left"), right: find("right"), remove: find("delete"), earlier: find("earlier"), later: find("later") };

  // ---------------------------------------------------------------------------
  // 2. Changes
  // ---------------------------------------------------------------------------

  // How the new PDF will be: the order of its pages, how far each one is turned (in quarters to the
  // right), and which ones are selected. It's replaced and never changed, so the older ones are there for "Undo".
  let now = { order: [], turns: {}, selected: new Set() };
  let past = [];

  function change(next) {
    past.push(now);
    now = { ...now, ...next };
    screen.changed();
    screen.draw();
  }

  function undo() {
    if (!past.length || screen.isMaking()) return;
    now = past.pop();
    screen.changed();
    screen.draw();
    screen.tell("undone");
    if (undoButton.disabled && document.activeElement === document.body) focusPage(current);
  }

  function turn(quarters) {
    const { selected } = now;
    if (!selected.size) return;
    const turns = { ...now.turns };
    // Not kept below 4, so that the sheet turns on in the same direction.
    for (const number of selected) turns[number] = (turns[number] || 0) + quarters;
    change({ turns });
    screen.tell("pagesTurned", { n: selected.size });
  }

  function deleteSelected() {
    const { order, selected } = now;
    if (!selected.size) return;
    if (selected.size === order.length) {
      screen.take([], [["errorAllPages"]]);
      return;
    }
    const { first } = findSelected(order, selected);
    const left = order.filter(function (number) { return !selected.has(number); });
    current = left[Math.min(first, left.length - 1)];
    change({ order: left, selected: new Set() });
    screen.tell("pagesDeleted", { n: selected.size });
    focusPage(current); // the button can't be used now
  }

  // "to" is the place of the first one, from 0.
  function moveSelected(to) {
    const order = movePages(now.order, now.selected, to);
    if (!now.selected.size || order.join() === now.order.join()) return;
    slide(function () { change({ order }); });
    const { first } = findSelected(now.order, now.selected);
    items[now.order[first]].el.scrollIntoView({ block: "nearest" });
    screen.tell("pagesMoved", { n: now.selected.size, to: first + 1, total: order.length });
  }

  function isChanged() {
    return now.order.length < items.length - 1
      || now.order.some(function (number, i) { return number !== i + 1 || (now.turns[number] || 0) % 4 !== 0; });
  }

  // ---------------------------------------------------------------------------
  // 3. Pages
  // ---------------------------------------------------------------------------

  // items[5] is page 5 of the original: { number, el, sheet, caption, canvas, failed }. Each keeps its elements for
  // as long as the file is open, so its picture stays.
  let items = [];
  const itemOf = new Map(); // from the elements
  let current = 0;          // the page that the keyboard is on
  let shown = "";           // the order that is on the screen

  function buildPages(pages) {
    // Most PDFs have upright pages. For slides, the cells are square, so that both ways fit.
    const wide = pages.filter(function (page) { return page.width > page.height; }).length > pages.length / 2;
    const tall = wide ? 1 : 1.414;
    grid.classList.toggle("wide", wide);
    grid.style.setProperty("--tall", tall);
    watcher.disconnect();
    near.clear();
    itemOf.clear();
    drawn.length = 0;
    items = [null, ...pages.map(function (page, i) { return makePage(page, i + 1, tall); })];
    shown = "";
  }

  function makePage(page, number, tall) {
    const sheet = make("i"), caption = make("span", "caption"), cell = make("span", "cell", sheet);
    const el = make("li", "", cell);
    el.append(caption);
    el.setAttribute("role", "option");
    const fit = fitSheet(page, tall);
    sheet.style.width = (fit.upright[0] * 100).toFixed(2) + "%";
    sheet.style.aspectRatio = (page.width / page.height).toFixed(4);
    const item = { number, el, cell, sheet, caption, fit, canvas: null, failed: false };
    itemOf.set(el, item);
    watcher.observe(el);
    return item;
  }

  function drawPage(item, i) {
    const { number, el, cell, sheet, caption, fit } = item;
    const quarters = now.turns[number] || 0;
    const [across, down] = quarters % 2 ? fit.sideways : fit.upright;
    sheet.style.transform = quarters ? "rotate(" + quarters * 90 + "deg) scale(" + (quarters % 2 ? fit.scale : 1).toFixed(4) + ")" : "";
    // The check mark is at the corner of the sheet, whatever its shape.
    cell.style.setProperty("--across", across.toFixed(4));
    cell.style.setProperty("--down", down.toFixed(4));
    caption.textContent = i + 1;
    const isSelected = now.selected.has(number), mark = cell.querySelector(".mark");
    if (isSelected && !mark) cell.append(make("span", "mark", makeIcon("check")));
    if (!isSelected && mark) mark.remove();
    el.setAttribute("aria-selected", String(isSelected));
    el.setAttribute("aria-label", number === i + 1 ? say("pageNow", { n: i + 1 }) : say("pageWas", { n: i + 1, old: number }));
    el.tabIndex = number === current ? 0 : -1;
  }

  function draw() {
    strip.hidden = true; // it's only for a file that isn't open yet
    const { order, selected } = now;
    if (!order.includes(current)) current = order[0];
    if (shown !== order.join()) {
      const hadFocus = grid.contains(document.activeElement);
      grid.replaceChildren(...order.map(function (number) { return items[number].el; }));
      shown = order.join();
      if (hadFocus) focusPage(current);
    }
    order.forEach(function (number, i) { drawPage(items[number], i); });

    sum.textContent = selected.size ? say("pagesSelected", { n: selected.size }) : say("sumPdf", { n: order.length });
    drawTools();
  }

  // Runs a change, then slides the pages that can be seen from where they were to where they are.
  function slide(run) {
    const moving = Array.from(near, function (item) { return item.el; });
    const before = moving.map(function (el) { return el.getBoundingClientRect(); });
    run();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    moving.forEach(function (el, i) {
      const after = el.getBoundingClientRect();
      const x = before[i].left - after.left, y = before[i].top - after.top;
      if (!x && !y) return;
      el.animate([{ transform: "translate(" + x + "px, " + y + "px)" }, { transform: "none" }], { duration: 180, easing: "ease-out" });
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Pictures. Only for pages on the screen or close to it: a long PDF has far too many.
  // ---------------------------------------------------------------------------

  const LONGEST = 210 * Math.min(2, window.devicePixelRatio || 1); // pixels
  const MOST_CANVASES = 80;
  const near = new Set(); // items
  const drawn = [];       // items with a picture, the oldest first
  let pictures = null;    // the open PDF, see pdf-pictures.js
  let drawing = false;

  const watcher = new IntersectionObserver(function (entries) {
    for (const entry of entries) {
      const item = itemOf.get(entry.target);
      if (item && entry.isIntersecting) near.add(item);
      else near.delete(item);
    }
    drawPictures();
  }, { rootMargin: "40% 0px" });

  async function openPictures(file) {
    if (pictures) pictures.close();
    pictures = null;
    const mine = items; // another file can be opened meanwhile
    let opened = null;
    try {
      opened = await window.PdfPictures.openPictures(file.source, file.password);
      // For a damaged PDF, the two libraries may not find the same pages. A wrong picture is worse than none.
      if (opened.count !== file.pages.length) throw new Error("other pages");
    } catch (error) {
      if (opened) opened.close();
      if (items === mine) showNumbers(file);
      return;
    }
    if (items !== mine) return opened.close();
    pictures = opened;
    drawPictures();
  }

  function showNumbers(file) {
    file.notes.push("noPictures");
    items.slice(1).forEach(showNumber);
    screen.draw();
  }
  // Without a picture, the number that the page had is all there is to know it by.
  function showNumber(item) {
    item.failed = true;
    item.sheet.className = "numbered";
    item.sheet.textContent = item.number;
  }

  async function drawPictures() {
    if (drawing || !pictures) return;
    drawing = true;
    const from = pictures;
    let item;
    while (from === pictures && (item = Array.from(near).find(function (other) { return !other.canvas && !other.failed; }))) {
      try {
        const canvas = await from.draw(item.number, LONGEST);
        if (from !== pictures) break;
        item.canvas = canvas;
        item.sheet.replaceChildren(canvas);
        drawn.push(item);
        forgetPictures();
      } catch (error) {
        if (from !== pictures) break;
        showNumber(item);
      }
    }
    drawing = false;
    if (from !== pictures) drawPictures(); // another file was opened
  }

  // Pictures take memory, so the oldest ones go. They are drawn again when they're needed.
  function forgetPictures() {
    for (let i = 0; i < drawn.length && drawn.length > MOST_CANVASES;) {
      const item = drawn[i];
      if (near.has(item)) { i++; continue; }
      drawn.splice(i, 1);
      item.canvas.width = item.canvas.height = 0; // some browsers keep the memory otherwise
      item.canvas = null;
      item.sheet.replaceChildren();
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Selecting
  // ---------------------------------------------------------------------------

  let anchor = 0; // where a range starts that is selected with Shift

  function select(numbers) {
    now = { ...now, selected: new Set(numbers) };
    screen.draw();
  }

  function toggle(number) {
    const selected = new Set(now.selected);
    if (!selected.delete(number)) selected.add(number);
    anchor = current = number;
    select(selected);
  }

  function selectTo(number) {
    const from = now.order.indexOf(anchor), to = now.order.indexOf(number);
    if (from < 0) return toggle(number);
    current = number;
    select([...now.selected, ...now.order.slice(Math.min(from, to), Math.max(from, to) + 1)]);
  }

  function selectAll() {
    const all = now.selected.size < now.order.length;
    select(all ? now.order : []);
    screen.tell(all ? "pagesSelected" : "sumPdf", { n: now.order.length });
  }

  function focusPage(number) {
    if (!items[number]) return;
    if (items[current]) items[current].el.tabIndex = -1;
    current = number;
    items[number].el.tabIndex = 0;
    items[number].el.focus();
  }

  grid.addEventListener("click", function (event) {
    const item = itemOf.get(event.target.closest("li"));
    if (!item || drag.ended) return;
    if (event.shiftKey) selectTo(item.number);
    else toggle(item.number);
  });

  // The letter of a key. With an Arabic keyboard, it's the one that the same key has in English.
  function letterOf(event) {
    return /^[a-z]$/i.test(event.key) ? event.key.toLowerCase() : event.code.replace("Key", "").toLowerCase();
  }

  grid.addEventListener("keydown", function (event) {
    const { order } = now;
    const at = order.indexOf(current);
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length;
    const forward = document.documentElement.dir === "rtl" ? -1 : 1;
    const steps = {
      ArrowRight: forward, ArrowLeft: -forward, ArrowDown: columns, ArrowUp: -columns,
      PageDown: columns * 3, PageUp: -columns * 3, Home: -at, End: order.length - 1 - at,
    };
    const ctrl = event.ctrlKey || event.metaKey;
    if (Object.hasOwn(steps, event.key) && !ctrl && !event.altKey) {
      let to = at + steps[event.key];
      if (event.key.startsWith("Page")) to = Math.max(0, Math.min(to, order.length - 1));
      if (order[to] !== undefined) {
        if (event.shiftKey) {
          if (!now.selected.has(anchor)) anchor = current;
          selectTo(order[to]);
        }
        focusPage(order[to]);
      }
    } else if (event.key === " " || event.key === "Enter") {
      if (event.shiftKey) selectTo(current);
      else toggle(current);
    } else if (event.key === "Escape" && now.selected.size && !drag.on) {
      select([]);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      deleteSelected();
    } else if (ctrl && letterOf(event) === "a") {
      select(order);
    } else {
      return;
    }
    event.preventDefault();
  });

  // ---------------------------------------------------------------------------
  // 6. Dragging. With the mouse right away, with a finger after holding it still for a moment, because
  //    moving a finger scrolls the page.
  // ---------------------------------------------------------------------------

  const HOLD = 350; // milliseconds
  const drag = { pointer: null, item: null, on: false, ended: false, x: 0, y: 0, ghost: null, timer: 0, place: null };

  grid.addEventListener("pointerdown", function (event) {
    if (drag.pointer !== null || event.button) return;
    drag.ended = false;
    const item = itemOf.get(event.target.closest("li"));
    if (!item) return;
    Object.assign(drag, { pointer: event.pointerId, item, x: event.clientX, y: event.clientY });
    if (event.pointerType !== "mouse") drag.timer = setTimeout(startDrag, HOLD);
  });

  window.addEventListener("pointermove", function (event) {
    if (event.pointerId !== drag.pointer) return;
    const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6;
    if (!drag.on && far) {
      if (event.pointerType === "mouse") startDrag();
      else stopDrag(); // it's scrolling
    }
    if (!drag.on) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    follow();
  });

  window.addEventListener("pointerup", function (event) {
    if (event.pointerId !== drag.pointer) return;
    const to = drag.on ? drag.place : null;
    stopDrag();
    setTimeout(function () { drag.ended = false; }, 50); // the browser's click comes before that
    if (to !== null) moveSelected(to);
  });
  window.addEventListener("pointercancel", function (event) { if (event.pointerId === drag.pointer) stopDrag(); });
  window.addEventListener("keydown", function (event) { if (event.key === "Escape" && drag.on) stopDrag(); });
  // While dragging, a finger must not scroll the page, and holding it must not open a menu.
  grid.addEventListener("touchmove", function (event) { if (drag.on) event.preventDefault(); }, { passive: false });
  grid.addEventListener("contextmenu", function (event) { if (drag.on || drag.timer) event.preventDefault(); });

  function startDrag() {
    const { item } = drag;
    clearTimeout(drag.timer);
    drag.timer = 0;
    drag.on = drag.ended = true; // the click that comes after this isn't meant
    if (!now.selected.has(item.number)) {
      anchor = current = item.number;
      select([item.number]);
    }
    const ghost = make("div", "held");
    if (item.canvas) {
      const copy = make("canvas");
      copy.width = item.canvas.width;
      copy.height = item.canvas.height;
      copy.getContext("2d").drawImage(item.canvas, 0, 0);
      copy.style.transform = "translate(-50%, -50%) rotate(" + (now.turns[item.number] || 0) * 90 + "deg)";
      ghost.append(copy);
    }
    if (now.selected.size > 1) ghost.append(make("b", "", String(now.selected.size)));
    drag.ghost = ghost;
    document.body.append(ghost);
    grid.classList.add("dragging");
    follow();
    requestAnimationFrame(scrollAlong);
  }

  function stopDrag() {
    clearTimeout(drag.timer);
    if (drag.ghost) drag.ghost.remove();
    if (marked) marked.classList.remove("gap-before", "gap-after");
    marked = null;
    grid.classList.remove("dragging");
    Object.assign(drag, { pointer: null, item: null, on: false, ghost: null, timer: 0, place: null });
  }

  // Finds where the pages would go, and shows it.
  function follow() {
    drag.ghost.style.transform = "translate(" + drag.x + "px, " + drag.y + "px)";
    const box = grid.getBoundingClientRect();
    const inside = document.elementFromPoint(drag.x, Math.max(1, Math.min(drag.y, bar.getBoundingClientRect().top - 1)));
    const el = inside && inside.closest("#pages-grid > li");
    let before = null;
    if (el) {
      const { left, width } = el.getBoundingClientRect();
      const rtl = document.documentElement.dir === "rtl";
      const second = (drag.x > left + width / 2) !== rtl;
      before = second ? el.nextElementSibling : el;
    } else if (drag.y < box.top) {
      before = grid.firstElementChild;
    } // else after the last one
    showPlace(before);
    const { order, selected } = now;
    const at = before ? order.indexOf(itemOf.get(before).number) : order.length;
    drag.place = order.slice(0, at).filter(function (number) { return !selected.has(number); }).length;
  }

  // Marks the gap before this page, or the one at the end.
  let marked = null;
  function showPlace(before) {
    if (marked) marked.classList.remove("gap-before", "gap-after");
    marked = before || grid.lastElementChild;
    marked.classList.add(before ? "gap-before" : "gap-after");
  }

  // Close to the top or the bottom of the screen, the page scrolls.
  function scrollAlong() {
    if (!drag.on) return;
    const EDGE = 70;
    const bottom = Math.min(innerHeight, bar.getBoundingClientRect().top);
    const speed = drag.y < EDGE ? drag.y - EDGE : drag.y > bottom - EDGE ? drag.y - bottom + EDGE : 0;
    if (speed) {
      window.scrollBy(0, Math.max(-24, Math.min(24, speed / 3)));
      follow();
    }
    requestAnimationFrame(scrollAlong);
  }

  // ---------------------------------------------------------------------------
  // 7. Tools
  // ---------------------------------------------------------------------------

  function drawTools() {
    const { order, selected } = now;
    const found = findSelected(order, selected);
    const had = document.activeElement;
    allButton.textContent = say(selected.size === order.length ? "selectNone" : "selectAll");
    undoButton.disabled = !past.length;
    buttons.left.disabled = buttons.right.disabled = buttons.remove.disabled = place.disabled = !found;
    buttons.earlier.disabled = !found || found.together && found.first === 0;
    buttons.later.disabled = !found || found.together && found.last === order.length - 1;
    place.value = found ? found.first + 1 : "";
    // A button that can't be used anymore loses the keyboard. The one beside it is the next best.
    if (found && had === buttons.earlier && had.disabled) (buttons.later.disabled ? place : buttons.later).focus();
    if (found && had === buttons.later && had.disabled) (buttons.earlier.disabled ? place : buttons.earlier).focus();
  }

  // Moves to the typed place. Too large is the end, and anything that is no number changes nothing.
  function moveToTyped() {
    const typed = plainDigits(place.value).trim();
    if (/^\d+$/.test(typed)) moveSelected(Number(typed) - 1);
    drawTools();
  }

  buttons.left.addEventListener("click", function () { turn(-1); });
  buttons.right.addEventListener("click", function () { turn(1); });
  buttons.remove.addEventListener("click", deleteSelected);
  buttons.earlier.addEventListener("click", function () { moveSelected(findSelected(now.order, now.selected).first - 1); });
  buttons.later.addEventListener("click", function () { moveSelected(findSelected(now.order, now.selected).first + 1); });
  place.addEventListener("change", moveToTyped);
  place.addEventListener("keydown", function (event) {
    if (event.key !== "Enter") return;
    event.preventDefault(); // or it would save the PDF
    moveToTyped();
    place.select();
  });
  allButton.addEventListener("click", selectAll);
  undoButton.addEventListener("click", undo);
  document.querySelector('[data-tool="pages"]').addEventListener("keydown", function (event) {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || letterOf(event) !== "z" || event.target === place) return;
    event.preventDefault();
    undo();
  });

  // The icons are the same as in the lists of the other tools. On phones, the words are only heard.
  for (const [name, icon] of [["left", "rotateLeft"], ["right", "rotate"], ["remove", "trash"], ["earlier", "earlier"], ["later", "later"]]) {
    buttons[name].prepend(makeIcon(icon));
  }

  // ---------------------------------------------------------------------------
  // 8. Start
  // ---------------------------------------------------------------------------

  const screen = App.startOneFile("pages", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "savingDetails", manyFiles: "errorOnePdf" },
    field: { focus: function () { focusPage(current); } },
    tools: bar.querySelector(".tools"),
    opened: function (file) {
      buildPages(file.pages);
      now = { order: file.pages.map(function (_, i) { return i + 1; }), turns: {}, selected: new Set() };
      past = [];
      current = anchor = 1;
      openPictures(file);
    },
    draw,
    hasWork: isChanged,
    findStop: function () {
      if (isChanged()) return null;
      screen.take([], [["errorNothing"]]);
      return items[current].el;
    },
    make: async function (file) {
      const { order, turns } = now;
      const bytes = await window.PdfWork.takePages(file.doc, order, turns);
      return { bytes, name: baseName(file.name, "file") + "-new.pdf", pages: order.length };
    },
    ready: function (result) { return say("pdfReady", { pages: say("pages", { n: result.pages }), size: sizeText(result.size) }); },
    failed: function () { return "errorDetails"; },
  });
})();
