// PDF & Image Toolbox: the screen of a tool that works on one PDF at a time. Split, Pages and File details
// work this way: choose a file, say what to do with it, download the result.
//
// 1. File     choosing and unlocking it
// 2. Drawing  showing the file, the messages and the buttons
// 3. Making   the result, and downloading it
// 4. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;
  const {
    makeUnknownSheet, makeGroup, newFile, openFile, tryPassword, drawFile, drawErrors, makeResult, drawResult, isShown, takeDrops,
  } = App.shared;

  // Starts the screen of the tool with this name. "own" is what this tool does its own way:
  //   section              (optional) the element that has all of it, if that isn't the whole tool
  //   texts                the text keys for { choose, other, working, manyFiles }. The first two are
  //                        the button for choosing a file, before and after there is one
  //   field                the first field, for the keyboard after a password. Anything with a focus()
  //   typeFirst            put the cursor there after opening a file too
  //   choose(sources)      (optional) gets the chosen files first, and calls take() for those that
  //                        belong here
  //   opened(file)         a file was opened: get the fields ready. If this fails, the file is refused
  //   draw(file)           draws the strip and the fields. Only called when a file is open
  //   findStop(file)       shows what must be fixed first, and gives the field for it
  //   make(file, onStep)   gives { bytes, name } and what the message needs. onStep(text key, values)
  //                        shows progress
  //   ready(result)        gives the message for a finished result
  //   failed(error)        gives the text key when it didn't work
  // Gives what the tool needs to change something itself: { changed, draw, tell, isBusy, take, close,
  // focus }. isBusy() is also true while the result shows, so that nothing talks over its message.
  // take(sources, errors) opens the first of these files, and shows these errors.
  function startOneFile(tool, own) {
    const section = own.section || document.querySelector('[data-tool="' + tool + '"]');
    const find = function (name) { return document.getElementById(tool + "-" + name); };
    const empty = find("empty"), strip = find("strip"), sum = find("sum"), panel = find("file"), about = find("about");
    const form = find("form"), problems = find("problems"), status = find("status"), said = find("said");
    const goButton = find("go"), addButton = find("add"), input = find("input");

    let file = null;     // as newFile() in shared.js makes it
    let errors = [];     // [text key, values], shown until the next change
    let busy = false;    // while making the result
    let result = null;   // { url, name, size, ... } of the last one
    let progress = null; // [text key, values]

    // -------------------------------------------------------------------------
    // 1. File
    // -------------------------------------------------------------------------

    async function takeFile(chosen, found = []) {
      if (!chosen.length && !found.length || busy) return;
      changed();
      errors.push(...found);
      if (chosen.length > 1) errors.push([own.texts.manyFiles]);
      if (!chosen.length) {
        draw();
        return;
      }
      // If the new file can't be opened, the one before it stays.
      const before = file && file.state === "opening" ? file.before : file;
      const next = newFile(chosen[0], function () { if (!busy) unlock(next); });
      next.before = before;
      file = next;
      draw();

      const code = await openFile(next, chosen[0]);
      if (file !== next) return; // another one was chosen meanwhile
      next.before = null;
      if (code === "locked") {
        draw();
        return;
      }
      if (code || !opened()) {
        file = before;
        errors.push([code || "errorDamaged", { name: next.name }]);
        draw();
        return;
      }
      // On a laptop the user can type right away. On a phone the keyboard would hide the strip.
      const waiting = [document.body, addButton].includes(document.activeElement);
      if (own.typeFirst && waiting && isShown(section) && matchMedia("(hover: hover)").matches) own.field.focus();
    }

    async function unlock(locked) {
      const code = await tryPassword(locked);
      if (code === "locked" || file !== locked) return;
      errors = [];
      if (code || !opened()) {
        file = null;
        errors.push([code || "errorDamaged", { name: locked.name }]);
        draw();
        addButton.focus();
        return;
      }
      own.field.focus();
    }

    // Gives false when the tool can't read the file after all.
    function opened() {
      try {
        own.opened(file);
      } catch (error) {
        return false;
      }
      draw();
      tell("fileOpened", { name: file.name, pages: say("pages", { n: file.pages.length }) });
      return true;
    }

    function close() {
      changed();
      file = null;
      draw();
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

    function draw() {
      const ready = Boolean(file) && file.state === "ready";
      App.setInUse(tool, Boolean(file));
      empty.hidden = Boolean(file);
      strip.hidden = panel.hidden = !file;
      sum.hidden = form.hidden = goButton.hidden = !ready;
      addButton.classList.toggle("main", !file);
      addButton.textContent = say(file ? own.texts.other : own.texts.choose);
      if (file) {
        if (about.firstChild !== file.about.text) {
          about.replaceChildren(file.about.text, file.about.lock, file.about.notes);
        }
        drawFile(file);
      }
      if (ready) own.draw(file);
      else if (file) strip.replaceChildren(makeGroup(makeUnknownSheet(), "", file.state === "locked" ? say("stripLocked") : ""));
      drawErrors(problems, errors);
      drawStatus();
    }

    function drawStatus() {
      panel.inert = form.inert = addButton.disabled = busy; // the form isn't always in the panel
      goButton.setAttribute("aria-disabled", String(busy));
      if (busy) status.textContent = say(progress[0], progress[1]);
      else if (result) drawResult(status, own.ready(result), result);
      else status.textContent = "";
    }

    // -------------------------------------------------------------------------
    // 3. Making
    // -------------------------------------------------------------------------

    async function go() {
      if (busy || !file || file.state !== "ready") return;
      const stop = own.findStop && own.findStop(file);
      if (stop) {
        stop.focus();
        return;
      }

      changed();
      // The fields are switched off for now, and the keyboard focus would get lost with them.
      if (panel.contains(document.activeElement)) goButton.focus();
      busy = true;
      progress = [own.texts.working];
      draw();
      const started = Date.now();
      let paused = 0;
      try {
        const { bytes, name, ...facts } = await own.make(file, async function (key, values) {
          // Let the browser show how far it is. Only long work needs to count.
          if (Date.now() - paused <= 100) return;
          if (key && Date.now() - started > 1000) {
            progress = [key, values];
            drawStatus();
          }
          await new Promise(function (done) { setTimeout(done, 20); });
          paused = Date.now();
        });
        result = { ...facts, ...makeResult(bytes, name) };
      } catch (error) {
        errors.push([own.failed(error), { name: file.name }]);
      }
      busy = false;
      draw();
      if (result) status.querySelector("a").click();
    }

    // -------------------------------------------------------------------------
    // 4. Start
    // -------------------------------------------------------------------------

    function chooseFile() {
      // The library can load while the user is choosing. If it fails, takeFile() reports it.
      window.PdfWork.loadLibrary().catch(function () {});
      input.click();
    }

    addButton.addEventListener("click", chooseFile);
    empty.addEventListener("click", chooseFile);
    const choose = own.choose || takeFile;
    input.addEventListener("change", function () {
      choose(Array.from(input.files));
      input.value = ""; // so the same file can be chosen again
    });
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      go();
    });
    takeDrops(section, function () { return busy; }, function (dropped) { choose(Array.from(dropped)); });
    App.onLang.push(draw);

    draw();
    return {
      changed, draw, tell, isBusy: function () { return busy || Boolean(result); },
      take: takeFile, close, focus: function () { addButton.focus(); },
    };
  }

  App.startOneFile = startOneFile;
})();
