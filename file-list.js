// PDF & Image Toolbox: the screen of a tool that makes one PDF out of a list of files. Merge and Images
// to PDF both work this way: add files, put them in order, download the result.
//
// 1. Files     adding, ordering and removing them
// 2. Drawing   showing the list, the messages and the buttons
// 3. Dragging  moving a file with the mouse or a finger
// 4. Making    the PDF, and downloading it
// 5. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;
  const { make, sizeText, drawFile, drawErrors, makeResult, drawResult, takeDrops } = App.shared;

  const ICONS = {
    up: "M12 19V5M5 12l7-7 7 7",
    down: "M12 5v14M5 12l7 7 7-7",
    remove: "M6 6l12 12M18 6L6 18",
    rotate: "M3 11h10v10H3zM9 4h4a5 5 0 0 1 5 5v5M14.5 11l3.5 3.5 3.5-3.5",
    grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  };

  function makeIcon(name) {
    const holder = document.createElement("template");
    holder.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';
    return holder.content.firstChild;
  }

  // Starts the screen of the tool with this name. "own" is what this tool does its own way:
  //   least                 the fewest files it needs
  //   texts                 the text keys for { few, working, failed }
  //   newFile(source)       makes a file, as newFile() in shared.js does
  //   buttons               more buttons for every file: { kind: function (file) }
  //   prepare()             called when the user goes to choose files
  //   open(file, source)    reads a file. Gives nothing when it worked, "locked", or an error's key
  //   drawStrip(files)      fills in file.group (its pages) and gives the list items for the strip
  //   findStop(files)       gives { error, field } when a file must be dealt with first
  //   make(files, onStep)   gives { bytes, name, pages }. onStep(text key, values) shows progress
  // Gives what the tool needs to change something itself: { files, changed, draw, refuse, tell }.
  function startFileList(tool, own) {
    const section = document.querySelector('[data-tool="' + tool + '"]');
    const find = function (name) { return document.getElementById(tool + "-" + name); };
    const strip = find("strip"), list = find("files"), empty = find("empty"), problems = find("problems");
    const goButton = find("go"), addButton = find("add"), clearButton = find("clear"), input = find("input");
    const options = find("options"), status = find("status"), said = find("said");

    // -------------------------------------------------------------------------
    // 1. Files
    // -------------------------------------------------------------------------

    // Each file has a row in the list and a group in the strip. Both stay the same elements for
    // as long as the file is in the list, so focus and dragging survive.
    const files = [];
    let errors = [];               // [text key, values], shown until the next change
    let queue = Promise.resolve(); // files are opened one at a time
    let busy = false;              // while making the PDF
    let result = null;             // { url, name, size, pages } of the last PDF
    let progress = null;           // [text key, values]

    function addFiles(chosen) {
      if (!chosen.length || busy) return;
      changed();
      const added = Array.from(chosen, function (source) {
        const file = own.newFile(source);
        file.row = makeRow(file);
        file.group = document.createElement("li");
        return [file, source];
      });
      files.push(...added.map(function (pair) { return pair[0]; }));
      draw();

      queue = queue.then(async function () {
        for (const [file, source] of added) {
          if (!files.includes(file)) continue; // removed while waiting
          const key = await own.open(file, source);
          if (key && key !== "locked") refuse(file, key);
          else draw();
        }
        const kept = added.filter(function (pair) { return files.includes(pair[0]); }).length;
        if (kept) tell("added", { n: kept });
      });
    }

    // Takes a file out that can't be used, and says why.
    function refuse(file, key) {
      const at = files.indexOf(file);
      if (at < 0) return; // removed while it was being opened
      files.splice(at, 1);
      errors.push([key, { name: file.name, kind: file.kind }]);
      draw();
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
      tell("moved", { name: file.name, n: to + 1, total: files.length });
    }

    function removeFile(file) {
      const at = files.indexOf(file);
      changed();
      animate(function () {
        files.splice(at, 1);
        draw();
      });
      tell("removed", { name: file.name });
      // Keep the keyboard where it was: on the next file, or on "Add" when none is left.
      const next = files[Math.min(at, files.length - 1)];
      (next ? next.row.querySelector(".remove") : addButton).focus();
    }

    function removeAll() {
      changed();
      files.length = 0;
      draw();
      tell("removedAll");
      addButton.focus();
    }

    // Any change makes the last result and the old errors out of date.
    function changed() {
      errors = [];
      if (result) URL.revokeObjectURL(result.url);
      result = null;
    }

    // For screen readers.
    function tell(key, values) { said.textContent = say(key, values); }

    // -------------------------------------------------------------------------
    // 2. Drawing
    // -------------------------------------------------------------------------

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
      for (const kind in own.buttons) button(kind, function () { own.buttons[kind](file); });
      const up = button("up", function () {
        moveFile(file, files.indexOf(file) - 1);
        if (up.disabled) down.focus();
      });
      const down = button("down", function () {
        moveFile(file, files.indexOf(file) + 1);
        if (down.disabled) up.focus();
      });
      button("remove", function () { removeFile(file); });

      const { picture, text, lock, notes } = file.about;
      row.append(...[grip, number, picture, text, controls, lock, notes].filter(Boolean));

      // Point at a file to see its pages in the strip.
      const point = function (on) {
        file.group.classList.toggle("pointed", on);
        strip.classList.toggle("pointing", on && file.group.isConnected);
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
      for (const [kind, key] of [["up", "moveUp"], ["down", "moveDown"], ["rotate", "rotate"], ["remove", "remove"]]) {
        if (get(kind)) get(kind).setAttribute("aria-label", say(key, { name: file.name }));
      }
      drawFile(file);
    }

    function drawStrip() {
      strip.replaceChildren(...own.drawStrip(files));
      if (!strip.querySelector(".pointed")) strip.classList.remove("pointing");
    }

    // Draws everything. "still" is a file whose row must not leave the page, not even for a
    // moment, because it has the focus or is being dragged: the other rows move around it.
    function draw(still) {
      const some = files.length > 0;
      App.setInUse(tool, some);
      empty.hidden = some;
      strip.hidden = list.hidden = !some;
      if (options) options.hidden = !some;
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
      const enough = files.length >= own.least;
      goButton.hidden = !enough;
      clearButton.hidden = files.length < 2;
      addButton.classList.toggle("main", !enough);
      drawStatus();
    }

    function drawStatus() {
      list.inert = addButton.disabled = clearButton.disabled = busy;
      if (options) options.disabled = busy;
      goButton.setAttribute("aria-disabled", String(busy));
      if (busy) {
        status.textContent = say(progress[0], progress[1]);
      } else if (result) {
        const pages = say("pages", { n: result.pages });
        drawResult(status, say("pdfReady", { pages: pages, size: sizeText(result.size) }), result);
      } else {
        const text = files.length && files.length < own.least ? say(own.texts.few) : "";
        if (status.textContent !== text) status.textContent = text;
      }
    }

    // Runs a change, then slides rows and strip groups from where they were to where they are.
    function animate(change) {
      const moving = files.flatMap(function (file) { return [file.row, file.group]; })
        .filter(function (el) { return el.isConnected; });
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

    // -------------------------------------------------------------------------
    // 3. Dragging
    // -------------------------------------------------------------------------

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

    // -------------------------------------------------------------------------
    // 4. Making
    // -------------------------------------------------------------------------

    async function go() {
      if (busy) return;
      changed();
      busy = true;
      progress = [own.texts.working];
      draw();
      await queue; // files that are still being opened

      const stop = own.findStop && own.findStop(files);
      if (stop || files.length < own.least) {
        busy = false;
        if (stop) errors.push(stop.error);
        draw();
        (stop ? stop.field : addButton).focus();
        return;
      }

      const started = Date.now();
      try {
        const { bytes, name, pages } = await own.make(files, async function (key, values) {
          // Only long work needs to count.
          if (Date.now() - started > 1000) {
            progress = [key, values];
            drawStatus();
          }
          // Let the browser show it.
          await new Promise(function (done) { setTimeout(done, 20); });
        });
        result = { ...makeResult(bytes, name), pages: pages };
      } catch (error) {
        errors.push([own.texts.failed]);
      }
      busy = false;
      draw();
      if (result) status.querySelector("a").click();
    }

    // -------------------------------------------------------------------------
    // 5. Start
    // -------------------------------------------------------------------------

    function chooseFiles() {
      if (own.prepare) own.prepare();
      input.click();
    }

    addButton.addEventListener("click", chooseFiles);
    empty.addEventListener("click", chooseFiles);
    input.addEventListener("change", function () {
      addFiles(input.files);
      input.value = ""; // so the same file can be chosen again
    });
    goButton.addEventListener("click", go);
    clearButton.addEventListener("click", removeAll);
    takeDrops(section, function () { return busy; }, addFiles);
    App.onLang.push(function () { draw(); });

    draw();
    return { files, changed, draw, refuse, tell };
  }

  App.startFileList = startFileList;
})();
