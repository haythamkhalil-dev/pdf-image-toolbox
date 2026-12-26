// PDF & Image Toolbox: the screen of a tool that works on a list of files. Merge and Images to PDF make
// one PDF of them this way: add files, put them in order, download the result. File details for
// photos and Resize images use it too, where the order doesn't matter.
//
// 1. Files     adding, ordering and removing them
// 2. Drawing   showing the list, the messages and the buttons, and only the start of a long list
// 3. Dragging  moving a file with the mouse or a finger
// 4. Making    the result, and downloading it
// 5. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;
  const { make, makeIcon, sizeText, drawFile, drawErrors, makeResult, drawResult, takeDrops, pause } = App.shared;

  // Starts the screen of the tool with this name. "own" is what this tool does its own way:
  //   section               (optional) the element that has all of it, if that isn't the whole tool
  //   least                 the fewest files it needs
  //   unordered             (optional) true when files can't be moved
  //   texts                 the text keys for { few, working, failed }
  //   newFile(source)       makes a file, as newFile() in shared.js does
  //   buttons               more buttons for every file: { kind: function (file) }
  //   prepare()             (optional) called when the user goes to choose files
  //   choose(sources)       (optional) gets the chosen files first, and calls take() for those that
  //                         belong here
  //   open(file, source)    reads a file. Gives nothing when it worked, "locked", or an error's key
  //   drawStrip(files)      fills in file.group (its pages) and gives the list items for the strip
  //   added()               (optional) called when new files are open, and that was announced
  //   isUseful(files)       (optional) false when there is nothing to do for these files
  //   settle(onStep)        (optional) finishes work that is still going on, before the result is made
  //   findStop(files)       (optional) gives { error, field } when a file must be dealt with first
  //   make(files, onStep)   gives { bytes, name } and what the message needs. onStep(text key, values)
  //                         shows progress
  //   ready(result)         (optional) gives the message for a finished result. Without it, the
  //                         result is a PDF, and make() gives its "pages"
  // Gives what the tool needs to change something itself: { files, changed, draw, refuse, tell, take,
  // close, focus }. take(sources, errors) adds files, and shows these errors.
  function startFileList(tool, own) {
    const section = own.section || document.querySelector('[data-tool="' + tool + '"]');
    const find = function (name) { return document.getElementById(tool + "-" + name); };
    const strip = find("strip"), list = find("files"), empty = find("empty"), problems = find("problems");
    const goButton = find("go"), addButton = find("add"), clearButton = find("clear"), input = find("input");
    const moreButton = find("more"), options = find("options"), status = find("status"), said = find("said");

    // -------------------------------------------------------------------------
    // 1. Files
    // -------------------------------------------------------------------------

    // Each file has a row in the list and a group in the strip. Both stay the same elements for
    // as long as the file is in the list, so focus and dragging survive.
    const files = [];
    let errors = [];               // [text key, values], shown until the next change
    let queue = Promise.resolve(); // files are opened one at a time
    let busy = false;              // while making the result
    let result = null;             // { url, name, size, ... } of the last one
    let progress = null;           // [text key, values]

    function addFiles(chosen, found = []) {
      if (!chosen.length && !found.length || busy) return;
      changed();
      errors.push(...found);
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
        if (kept && own.added) own.added();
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

    function close() {
      changed();
      files.length = 0;
      draw();
    }

    function removeAll() {
      close();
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
      const grip = own.unordered ? null : make("span", "grip", makeIcon("grip"));
      if (grip) grip.addEventListener("pointerdown", function (event) { startDrag(event, file); });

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
      if (!own.unordered) {
        const up = button("up", function () {
          moveFile(file, files.indexOf(file) - 1);
          if (up.disabled) down.focus();
        });
        const down = button("down", function () {
          moveFile(file, files.indexOf(file) + 1);
          if (down.disabled) up.focus();
        });
      }
      button("remove", function () { removeFile(file); });

      const { picture, text, lock, found, notes } = file.about;
      row.append(...[grip, number, picture, text, controls, lock, found, notes].filter(Boolean));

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
      if (!own.unordered) {
        get("up").disabled = at === 0;
        get("down").disabled = at === files.length - 1;
        get("grip").hidden = files.length < 2;
      }
      for (const [kind, key] of [["up", "moveUp"], ["down", "moveDown"], ["rotate", "rotate"], ["remove", "remove"]]) {
        if (get(kind)) get(kind).setAttribute("aria-label", say(key, { name: file.name }));
      }
      drawFile(file);
    }

    function drawStrip() {
      strip.replaceChildren(...own.drawStrip(files));
      if (!strip.querySelector(".pointed")) strip.classList.remove("pointing");
    }

    // With many files, the button should not be far below. So a tool with a "more" button first lists
    // only these.
    const MOST_ROWS = 6;
    let showAll = false;

    function drawMore() {
      if (!moreButton) return;
      if (!files.length) showAll = false;
      const isLong = files.length > MOST_ROWS && !showAll;
      list.classList.toggle("short", isLong);
      moreButton.hidden = !isLong;
      moreButton.textContent = say("showAll", { n: files.length });
    }
    function showMore() {
      showAll = true;
      draw();
      files[MOST_ROWS].row.querySelector(".remove").focus(); // the button is gone now
    }

    function isEnough() { return files.length >= own.least && (!own.isUseful || own.isUseful(files)); }

    // Draws everything. "still" is a file whose row must not leave the page, not even for a
    // moment, because it has the focus or is being dragged: the other rows move around it.
    function draw(still) {
      const some = files.length > 0;
      // An order takes time to make. Files where it doesn't matter are quickly chosen again.
      App.setInUse(tool, some, busy || files.length > 1 && !own.unordered && !result);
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

      drawMore();
      drawErrors(problems, errors);
      goButton.hidden = !isEnough();
      clearButton.hidden = files.length < 2;
      addButton.classList.toggle("main", !isEnough());
      drawStatus();
    }

    function drawStatus() {
      list.inert = addButton.disabled = clearButton.disabled = busy;
      if (options) options.disabled = busy;
      goButton.setAttribute("aria-disabled", String(busy));
      if (busy) {
        status.textContent = say(progress[0], progress[1]);
      } else if (result) {
        const text = own.ready ? own.ready(result) : say("pdfReady", { pages: say("pages", { n: result.pages }), size: sizeText(result.size) });
        drawResult(status, text, result);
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
      const started = Date.now();
      let paused = 0;
      const onStep = async function (key, values) {
        // Let the browser show how far it is, but not for each of many small files. Only long work needs to count.
        if (Date.now() - paused <= 100) return;
        if (Date.now() - started > 1000) {
          progress = [key, values];
          drawStatus();
        }
        await pause();
        paused = Date.now();
      };
      await queue; // files that are still being opened
      if (own.settle) await own.settle(onStep);

      const stop = own.findStop && own.findStop(files);
      if (stop || !isEnough()) {
        busy = false;
        if (stop) errors.push(stop.error);
        draw();
        (stop ? stop.field : addButton).focus();
        return;
      }

      try {
        const { bytes, name, ...facts } = await own.make(files, onStep);
        result = { ...facts, ...makeResult(bytes, name) };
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

    const choose = own.choose || addFiles;

    addButton.addEventListener("click", chooseFiles);
    empty.addEventListener("click", chooseFiles);
    input.addEventListener("change", function () {
      choose(Array.from(input.files));
      input.value = ""; // so the same file can be chosen again
    });
    goButton.addEventListener("click", go);
    clearButton.addEventListener("click", removeAll);
    if (moreButton) moreButton.addEventListener("click", showMore);
    list.classList.toggle("unordered", Boolean(own.unordered));
    takeDrops(section, function () { return busy; }, function (dropped) { choose(Array.from(dropped)); });
    App.onLang.push(function () { draw(); });

    draw();
    return { files, changed, draw, refuse, tell, take: addFiles, close, focus: function () { addButton.focus(); } };
  }

  App.startFileList = startFileList;
})();
