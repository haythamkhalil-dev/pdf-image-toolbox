// PDF Toolbox: the Merge screen. pdf-work.js opens and joins the PDFs, and shared.js has what
// this screen has in common with the others.
//
// 1. Files     adding, unlocking, ordering and removing them
// 2. Drawing   showing the strip and the list
// 3. Merging   making the PDF and downloading it
// 4. Start

(function () {
  "use strict";

  // tests.html has no Merge screen, so nothing starts there.
  if (!document.getElementById("merge-files")) return;

  const App = window.PdfToolbox;
  const say = App.say;
  const {
    make, planStrip, makeSheets, makeUnknownSheet, newFile, openFile, tryPassword, drawFile, sizeText,
    drawErrors, makeResult, drawResult, takeDrops,
  } = App.shared;

  // ---------------------------------------------------------------------------
  // 1. Files
  // ---------------------------------------------------------------------------

  const section = document.querySelector('[data-tool="merge"]');
  const find = function (name) { return document.getElementById("merge-" + name); };
  const strip = find("strip"), list = find("files"), empty = find("empty"), problems = find("problems");
  const goButton = find("go"), addButton = find("add"), clearButton = find("clear"), input = find("input");
  const status = find("status"), said = find("said");

  // Files as newFile() in shared.js makes them, each with a row in the list and a group in the
  // strip (its pages). Both stay the same elements for as long as the file is in the list, so
  // focus and dragging survive.
  let files = [];
  let errors = [];              // [text key, values], shown until the next change
  let queue = Promise.resolve(); // files are opened one at a time
  let busy = false;              // while merging
  let result = null;             // { url, name, size, pages } of the last merge
  let progress = null;           // [text key, values]

  function addFiles(chosen) {
    if (!chosen.length || busy) return;
    changed();
    const added = Array.from(chosen, function (source) {
      const file = newFile(source, function () { if (!busy) unlock(file); });
      file.row = makeRow(file);
      file.group = document.createElement("li");
      return [file, source];
    });
    files.push(...added.map(function (pair) { return pair[0]; }));
    draw();

    queue = queue.then(async function () {
      for (const [file, source] of added) {
        if (!files.includes(file)) continue; // removed while waiting
        const code = await openFile(file, source);
        if (code && code !== "locked") refuse(file, code);
        else draw();
      }
      const kept = added.filter(function (pair) { return files.includes(pair[0]); }).length;
      if (kept) said.textContent = say("added", { n: kept });
    });
  }

  function refuse(file, key) {
    if (!files.includes(file)) return; // removed while it was being opened
    files = files.filter(function (other) { return other !== file; });
    errors.push([key, { name: file.name }]);
    draw();
  }

  async function unlock(file) {
    const code = await tryPassword(file);
    if (code === "locked") return;
    if (code) return refuse(file, code);
    if (!files.includes(file)) return;
    errors = [];
    draw();
    said.textContent = say("unlocked", { name: file.name });
    const next = files.find(function (other) { return other.state === "locked"; });
    if (next) next.row.querySelector("input").focus();
    else (files.length > 1 ? goButton : addButton).focus();
  }

  function moveFile(file, to) {
    const from = files.indexOf(file);
    if (from === to || to < 0 || to >= files.length) return;
    changed();
    animate(function () {
      files.splice(from, 1);
      files.splice(to, 0, file);
      draw(file);
    });
    said.textContent = say("moved", { name: file.name, n: to + 1, total: files.length });
  }

  function removeFile(file) {
    const at = files.indexOf(file);
    changed();
    animate(function () {
      files.splice(at, 1);
      draw();
    });
    said.textContent = say("removed", { name: file.name });
    // Keep the keyboard where it was: on the next file, or on "Add PDFs" when none is left.
    const next = files[Math.min(at, files.length - 1)];
    (next ? next.row.querySelector(".remove") : addButton).focus();
  }

  // Any change makes the last result and the old errors out of date.
  function changed() {
    errors = [];
    if (result) URL.revokeObjectURL(result.url);
    result = null;
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  const ICONS = {
    up: "M12 19V5M5 12l7-7 7 7",
    down: "M12 5v14M5 12l7 7 7-7",
    remove: "M6 6l12 12M18 6L6 18",
    grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  };

  function makeIcon(name) {
    const holder = document.createElement("template");
    holder.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';
    return holder.content.firstChild;
  }

  function makeRow(file) {
    const row = make("li", "file");
    const grip = make("span", "grip", makeIcon("grip"));
    grip.addEventListener("pointerdown", function (event) { startDrag(event, file); });

    const number = make("span", "number");
    number.setAttribute("aria-hidden", "true"); // the list is numbered already
    const controls = make("div", "controls");
    const button = function (kind, act) {
      const el = make("button", kind, makeIcon(kind));
      el.type = "button";
      el.addEventListener("click", act);
      controls.append(el);
      return el;
    };
    const up = button("up", function () {
      moveFile(file, files.indexOf(file) - 1);
      if (up.disabled) down.focus();
    });
    const down = button("down", function () {
      moveFile(file, files.indexOf(file) + 1);
      if (down.disabled) up.focus();
    });
    button("remove", function () { removeFile(file); });

    row.append(grip, number, file.about.text, controls, file.about.lock, file.about.notes);

    // Point at a file to see its pages in the strip.
    const point = function (on) {
      strip.classList.toggle("pointing", on);
      file.group.classList.toggle("pointed", on);
    };
    row.addEventListener("pointerenter", function () { point(true); });
    row.addEventListener("pointerleave", function () { point(false); });
    return row;
  }

  function drawRow(file) {
    const at = files.indexOf(file);
    const get = function (name) { return file.row.querySelector("." + name); };
    get("number").textContent = at + 1;
    get("up").disabled = at === 0;
    get("down").disabled = at === files.length - 1;
    get("grip").hidden = files.length < 2;
    for (const [kind, key] of [["up", "moveUp"], ["down", "moveDown"], ["remove", "remove"]]) {
      get(kind).setAttribute("aria-label", say(key, { name: file.name }));
    }
    drawFile(file);
  }

  function drawStrip() {
    const plans = planStrip(files.map(function (file) { return file.pages.length; }));
    let last = 0;
    files.forEach(function (file, i) {
      const ready = file.state === "ready";
      const sheets = ready ? makeSheets(file.pages, plans[i]) : makeUnknownSheet();
      const caption = make("span", "caption", make("b", "", String(i + 1)));
      if (ready) {
        const from = last + 1;
        last += file.pages.length;
        caption.append(" " + say("pageRange", { n: file.pages.length, from: from, to: last }));
      } else if (file.state === "locked") {
        caption.append(" " + say("stripLocked"));
      }
      file.group.className = "group" + (i % 2 ? " soft" : "") + (file.group.classList.contains("pointed") ? " pointed" : "");
      file.group.replaceChildren(sheets, caption);
    });
    strip.replaceChildren(...files.map(function (file) { return file.group; }));
    if (!strip.querySelector(".pointed")) strip.classList.remove("pointing");
  }

  // Draws everything. "still" is a file whose row must not leave the page, not even for a
  // moment, because it has the focus or is being dragged: the other rows move around it.
  function draw(still) {
    const some = files.length > 0;
    empty.hidden = some;
    strip.hidden = list.hidden = !some;
    drawStrip();
    files.forEach(drawRow);

    if (still && still.row.parentNode === list) {
      const at = files.indexOf(still);
      files.slice(0, at).forEach(function (file) { list.insertBefore(file.row, still.row); });
      list.append(...files.slice(at + 1).map(function (file) { return file.row; }));
    } else {
      const rows = files.map(function (file) { return file.row; });
      for (const row of Array.from(list.children)) if (!rows.includes(row)) row.remove();
      rows.forEach(function (row, i) {
        if (list.children[i] !== row) list.insertBefore(row, list.children[i] || null);
      });
    }

    drawErrors(problems, errors);
    const enough = files.length > 1;
    goButton.hidden = !enough;
    clearButton.hidden = !enough;
    addButton.classList.toggle("main", !enough);
    drawStatus();
  }

  function drawStatus() {
    list.inert = addButton.disabled = clearButton.disabled = busy;
    goButton.setAttribute("aria-disabled", String(busy));
    if (busy) {
      status.textContent = say(progress[0], progress[1]);
    } else if (result) {
      const pages = say("pages", { n: result.pages });
      drawResult(status, say("pdfReady", { pages: pages, size: sizeText(result.size) }), result);
    } else {
      const text = files.length === 1 ? say("needMore") : "";
      if (status.textContent !== text) status.textContent = text;
    }
  }

  // Runs a change, then slides rows and strip groups from where they were to where they are.
  function animate(change) {
    const moving = files.flatMap(function (file) { return [file.row, file.group]; });
    const before = moving.map(function (el) { return el.getBoundingClientRect(); });
    change();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    moving.forEach(function (el, i) {
      if (!el.isConnected) return;
      const now = el.getBoundingClientRect();
      const x = before[i].left - now.left, y = before[i].top - now.top;
      if (!x && !y) return;
      el.animate([{ transform: "translate(" + x + "px, " + y + "px)" }, { transform: "none" }],
        { duration: 180, easing: "ease-out" });
    });
  }

  // Dragging by the grip. The row stays in the list, and swaps places as the pointer passes
  // the middle of another row. The arrow buttons do the same without dragging.
  function startDrag(event, file) {
    if (event.button || busy) return;
    event.preventDefault();
    const grip = event.currentTarget;
    grip.setPointerCapture(event.pointerId);
    file.row.classList.add("dragged");

    const move = function (event) {
      const at = files.indexOf(file);
      const middle = function (other) {
        // offsetTop ignores the slide that may still be running.
        return list.getBoundingClientRect().top + other.row.offsetTop - list.offsetTop + other.row.offsetHeight / 2;
      };
      let to = at;
      while (to > 0 && event.clientY < middle(files[to - 1])) to--;
      while (to < files.length - 1 && event.clientY > middle(files[to + 1])) to++;
      moveFile(file, to);
    };
    const stop = function () {
      grip.removeEventListener("pointermove", move);
      file.row.classList.remove("dragged");
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("lostpointercapture", stop, { once: true });
  }

  // ---------------------------------------------------------------------------
  // 3. Merging
  // ---------------------------------------------------------------------------

  async function merge() {
    if (busy) return;
    changed();
    busy = true;
    progress = ["merging"];
    draw();
    await queue; // files that are still being opened

    const locked = files.find(function (file) { return file.state === "locked"; });
    if (locked || files.length < 2) {
      busy = false;
      if (locked) errors.push(["errorStillLocked", { name: locked.name }]);
      draw();
      if (locked) locked.row.querySelector("input").focus();
      else addButton.focus();
      return;
    }

    const started = Date.now();
    try {
      const docs = files.map(function (file) { return file.doc; });
      const bytes = await window.PdfWork.joinPdfs(docs, async function (step) {
        // Only long merges need to count.
        if (Date.now() - started > 1000) {
          progress = step < docs.length
            ? ["mergingFile", { n: step + 1, total: docs.length }]
            : ["mergingEnd"];
          drawStatus();
        }
        // Let the browser show it.
        await new Promise(function (done) { setTimeout(done, 20); });
      });
      const pages = files.reduce(function (sum, file) { return sum + file.pages.length; }, 0);
      result = { ...makeResult(bytes, "merged.pdf"), pages: pages };
    } catch (error) {
      errors.push(["errorMerge"]);
    }
    busy = false;
    draw();
    if (result) status.querySelector("a").click();
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  function chooseFiles() {
    // The library can load while the user is choosing. If it fails, addFiles() reports it.
    window.PdfWork.loadLibrary().catch(function () {});
    input.click();
  }

  addButton.addEventListener("click", chooseFiles);
  empty.addEventListener("click", chooseFiles);
  input.addEventListener("change", function () {
    addFiles(input.files);
    input.value = ""; // so the same file can be chosen again
  });
  goButton.addEventListener("click", merge);
  clearButton.addEventListener("click", function () {
    changed();
    files = [];
    draw();
    said.textContent = say("removedAll");
    addButton.focus();
  });

  takeDrops(section, function () { return busy; }, addFiles);

  App.onLang.push(draw);
  draw();
})();
