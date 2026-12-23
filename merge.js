// PDF Toolbox: the Merge screen. pdf-work.js opens and joins the PDFs.
//
// 1. Strip     which pages of the result to draw
// 2. Files     adding, unlocking, ordering and removing them
// 3. Drawing   showing the strip and the list
// 4. Merging   making the PDF and downloading it
// 5. Start

(function () {
  "use strict";

  const App = window.PdfToolbox;
  const say = App.say;

  // ---------------------------------------------------------------------------
  // 1. Strip
  // ---------------------------------------------------------------------------

  const FILE_ROOM = 12;  // sheets for one file: about one line on a laptop
  const STRIP_ROOM = 48; // sheets for all files, so the list below isn't pushed too far down

  // Decides how to draw files with these page counts. Gives, for each file, how many pages to
  // draw at its start and end, and how many to leave out in between. Short files stay whole
  // for as long as possible, and a long file always keeps its first and last page.
  function planStrip(counts) {
    let most = FILE_ROOM;
    const room = function () {
      return counts.reduce(function (sum, count) { return sum + Math.min(count, most); }, 0);
    };
    while (most > 3 && room() > STRIP_ROOM) most--;
    return counts.map(function (count) {
      if (count <= most) return { start: count, skipped: 0, end: 0 };
      // The count between the pages takes the room of one sheet.
      return { start: most - 2, skipped: count - most + 1, end: 1 };
    });
  }

  // For tests.js.
  App.planStrip = planStrip;
  if (!document.getElementById("merge-files")) return;

  // ---------------------------------------------------------------------------
  // 2. Files
  // ---------------------------------------------------------------------------

  const section = document.querySelector('[data-tool="merge"]');
  const find = function (name) { return document.getElementById("merge-" + name); };
  const strip = find("strip"), list = find("files"), empty = find("empty"), problems = find("problems");
  const goButton = find("go"), addButton = find("add"), clearButton = find("clear"), input = find("input");
  const status = find("status"), said = find("said");

  // Each file: { name, size, bytes, state, doc, pages, notes, row, group }. The state is
  // "opening", "locked" or "ready". The row and the group (its pages in the strip) stay the
  // same elements for as long as the file is in the list, so focus and dragging survive.
  let files = [];
  let errors = [];              // [text key, file name], shown until the next change
  let queue = Promise.resolve(); // files are opened one at a time
  let busy = false;              // while merging
  let result = null;             // { url, pages, size } of the last merge
  let progress = null;           // [text key, values]

  function addFiles(chosen) {
    if (!chosen.length || busy) return;
    changed();
    const added = Array.from(chosen, function (source) {
      const file = { name: source.name, size: source.size, state: "opening", pages: [], notes: [] };
      file.row = makeRow(file);
      file.group = document.createElement("li");
      return [file, source];
    });
    files.push(...added.map(function (pair) { return pair[0]; }));
    draw();

    queue = queue.then(async function () {
      for (const [file, source] of added) {
        if (!files.includes(file)) continue; // removed while waiting
        try {
          file.bytes = await source.arrayBuffer();
        } catch (error) {
          refuse(file, "errorUnreadable");
          continue;
        }
        await openFile(file);
      }
      const kept = added.filter(function (pair) { return files.includes(pair[0]); }).length;
      if (kept) said.textContent = say("added", { n: kept });
    });
  }

  // Opens a file's bytes. Gives an error code, or nothing when it worked.
  async function openFile(file, password) {
    try {
      Object.assign(file, await window.PdfWork.openPdf(file.bytes, password), { state: "ready", bytes: null });
      draw();
    } catch (error) {
      if (error.code === "wrongPassword") return error.code;
      if (error.code === "locked") {
        file.state = "locked";
        draw();
        return error.code;
      }
      refuse(file, { notPdf: "errorNotPdf", noLibrary: "errorNoLibrary" }[error.code] || "errorDamaged");
    }
  }

  function refuse(file, key) {
    if (!files.includes(file)) return; // removed while it was being opened
    files = files.filter(function (other) { return other !== file; });
    errors.push([key, file.name]);
    draw();
  }

  async function unlock(file) {
    const form = file.row.querySelector("form");
    const field = form.querySelector("input");
    const wrong = form.querySelector(".wrong");
    const code = field.value ? await openFile(file, field.value) : "locked";
    const failed = code === "locked" || code === "wrongPassword";
    file.wrong = failed;
    drawRow(file);
    if (failed) {
      // Emptied first, so that screen readers read it again on every try.
      wrong.textContent = "";
      wrong.textContent = say("wrongPassword");
      field.select();
      field.focus();
      return;
    }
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
  // 3. Drawing
  // ---------------------------------------------------------------------------

  const ICONS = {
    up: "M12 19V5M5 12l7-7 7 7",
    down: "M12 5v14M5 12l7 7 7-7",
    remove: "M6 6l12 12M18 6L6 18",
    grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  };

  // make("p", "note", "Hello") gives <p class="note">Hello</p>.
  function make(tag, className, content) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (content) el.append(content);
    return el;
  }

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
    const text = make("div", "file-text");
    const name = make("bdi", "", file.name);
    name.dir = "auto";
    text.append(make("div", "file-name", name), make("div", "facts"));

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

    row.append(grip, number, text, controls, makeLock(file), make("ul", "notes"));

    // Point at a file to see its pages in the strip.
    const point = function (on) {
      strip.classList.toggle("pointing", on);
      file.group.classList.toggle("pointed", on);
    };
    row.addEventListener("pointerenter", function () { point(true); });
    row.addEventListener("pointerleave", function () { point(false); });
    return row;
  }

  let lockCount = 0;
  function makeLock(file) {
    const id = "lock-" + ++lockCount;
    const form = make("form", "lock");
    const label = make("label", "lock-label");
    label.htmlFor = id;
    const field = make("input");
    field.id = id;
    field.type = "password";
    field.autocomplete = "off";
    field.setAttribute("aria-describedby", id + "-about " + id + "-wrong");
    const about = make("p", "lock-about");
    about.id = id + "-about";
    const wrong = make("p", "wrong");
    wrong.id = id + "-wrong";
    wrong.setAttribute("role", "alert");
    const button = make("button", "button");
    form.append(about, label, field, button, wrong);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!busy) unlock(file);
    });
    return form;
  }

  function sizeText(bytes) {
    const mb = bytes / 1e6;
    return mb < 0.1
      ? say("sizeKB", { size: Math.max(1, Math.round(bytes / 1000)) })
      : say("sizeMB", { size: mb.toFixed(1) });
  }

  function drawRow(file) {
    const at = files.indexOf(file);
    const get = function (name) { return file.row.querySelector("." + name); };
    const ready = file.state === "ready";
    get("number").textContent = at + 1;
    const pages = file.state === "opening" ? say("opening") : ready && say("pages", { n: file.pages.length });
    get("facts").textContent = pages
      ? say("fileFacts", { pages: pages, size: sizeText(file.size) })
      : sizeText(file.size);
    get("up").disabled = at === 0;
    get("down").disabled = at === files.length - 1;
    get("grip").hidden = files.length < 2;
    for (const [kind, key] of [["up", "moveUp"], ["down", "moveDown"], ["remove", "remove"]]) {
      get(kind).setAttribute("aria-label", say(key, { name: file.name }));
    }

    const form = get("lock");
    form.hidden = file.state !== "locked";
    get("lock-about").textContent = say("lockedFile");
    get("lock-label").textContent = say("password");
    get("button").textContent = say("unlock");
    get("wrong").textContent = file.wrong ? say("wrongPassword") : "";
    form.querySelector("input").setAttribute("aria-invalid", String(Boolean(file.wrong)));

    get("notes").replaceChildren(...file.notes.map(function (note) {
      return make("li", "", say("note" + note[0].toUpperCase() + note.slice(1)));
    }));
  }

  function drawStrip() {
    const plans = planStrip(files.map(function (file) { return file.pages.length; }));
    let last = 0;
    files.forEach(function (file, i) {
      const sheets = make("span", "sheets");
      sheets.setAttribute("aria-hidden", "true");
      const caption = make("span", "caption", make("b", "", String(i + 1)));
      if (file.state === "ready") {
        const { start, skipped, end } = plans[i];
        const from = last + 1;
        last += file.pages.length;
        sheets.append(...file.pages.slice(0, start).map(makeSheet));
        if (skipped) sheets.append(make("span", "skipped", "+" + skipped));
        if (end) sheets.append(...file.pages.slice(-end).map(makeSheet));
        caption.append(" " + say("pageRange", { n: file.pages.length, from: from, to: last }));
      } else {
        sheets.append(make("i", "unknown"));
        if (file.state === "locked") caption.append(" " + say("stripLocked"));
      }
      file.group.className = "group" + (i % 2 ? " soft" : "") + (file.group.classList.contains("pointed") ? " pointed" : "");
      file.group.replaceChildren(sheets, caption);
    });
    strip.replaceChildren(...files.map(function (file) { return file.group; }));
    if (!strip.querySelector(".pointed")) strip.classList.remove("pointing");
  }

  // A sheet has the shape of its page. Very long pages are drawn shorter.
  function makeSheet(page) {
    const longest = Math.max(page.width, page.height) || 1;
    const sheet = make("i");
    sheet.style.setProperty("--w", Math.max(0.3, page.width / longest).toFixed(3));
    sheet.style.setProperty("--h", Math.max(0.3, page.height / longest).toFixed(3));
    return sheet;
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

    // Only when they changed, or screen readers would read them again after every step.
    const messages = errors.map(function (error) { return say(error[0], { name: error[1] }); });
    if (messages.join() !== Array.from(problems.children, function (li) { return li.textContent; }).join()) {
      problems.replaceChildren(...messages.map(function (message) { return make("li", "", message); }));
    }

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
      const link = make("a", "", say("downloadAgain"));
      link.href = result.url;
      link.download = "merged.pdf";
      const text = say("mergeDone", { pages: say("pages", { n: result.pages }), size: sizeText(result.size) });
      status.replaceChildren(text + " ", link);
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
  // 4. Merging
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
      if (locked) errors.push(["errorStillLocked", locked.name]);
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
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const pages = files.reduce(function (sum, file) { return sum + file.pages.length; }, 0);
      result = { url: url, pages: pages, size: bytes.length };
    } catch (error) {
      errors.push(["errorMerge", ""]);
    }
    busy = false;
    draw();
    if (result) status.querySelector("a").click();
  }

  // ---------------------------------------------------------------------------
  // 5. Start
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

  // Files can be dropped anywhere on the page while this tool is open.
  const hasFiles = function (event) {
    return !section.hidden && !busy && event.dataTransfer && event.dataTransfer.types.includes("Files");
  };
  window.addEventListener("dragover", function (event) {
    if (hasFiles(event)) section.classList.add("dropping");
  });
  window.addEventListener("dragleave", function (event) {
    if (!event.relatedTarget) section.classList.remove("dropping"); // left the window
  });
  window.addEventListener("drop", function (event) {
    section.classList.remove("dropping");
    if (hasFiles(event)) addFiles(event.dataTransfer.files);
  });

  App.onLang.push(draw);
  draw();
})();
