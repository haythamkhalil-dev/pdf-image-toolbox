// PDF & Image Toolbox: the screen of a tool that works on one PDF at a time. Split, Pages, Page numbers, Watermark, Compress
// PDF, PDF to images and File details work this way: choose a file, say what to do with it, download the result.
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
    makeUnknownSheet, makeGroup, newFile, openFile, tryPassword, drawFile, drawErrors, makeResult, drawResult, isShown, takeDrops, pause,
  } = App.shared;

  // Starts the screen of the tool with this name. "own" is what this tool does its own way:
  //   section              (optional) the element that has all of it, if that isn't the whole tool
  //   texts                the text keys for { choose, other, working, manyFiles }. The first two are
  //                        the button for choosing a file, before and after there is one
  //   field                the first field, for the keyboard after a password. Anything with a focus()
  //   tools                (optional) an element with more buttons. They can't be used while the result is made
  //   typeFirst            put the cursor there after opening a file too
  //   choose(sources)      (optional) gets the chosen files first, and calls take() for those that
  //                        belong here
  //   prepare(file)        (optional) more to do before a file counts as open. Gives nothing when it worked, or
  //                        an error's key
  //   opened(file)         a file was opened: get the fields ready. If this fails, the file is refused
  //   drop(file)           (optional) this file isn't needed anymore
  //   draw(file)           draws the strip and the fields. Only called when a file is open
  //   goes(file)           (optional) gives "later" while the main button can't be used yet, and "never" when there is
  //                        nothing to save
  //   findStop(file)       (optional) shows what must be fixed first, and gives the field for it
  //   hasWork(file)        (optional) did the user change something that isn't quickly done again?
  //   make(file, onStep)   gives { bytes, name } and what the message needs. onStep(text key, values)
  //                        shows progress
  //   canStop              (optional) the user can stop long work. onStep() then fails with "stopped". texts.stopped can
  //                        have another message for it
  //   ready(result)        gives the message for a finished result
  //   failed(error)        gives the text key when it didn't work. The text can have {name}, and {page} if
  //                        the error has one
  // Gives what the tool needs to change something itself: { changed, draw, tell, saySum, isBusy, take, close,
  // focus, isMaking }. saySum() lets screen readers hear the new sum once the typing stops, not after every key. isBusy()
  // is also true while the result shows, so that nothing talks over its message. isMaking() is only true before that.
  // take(sources, errors) opens the first of these files, and shows these errors.
  function startOneFile(tool, own) {
    const section = own.section || document.querySelector('[data-tool="' + tool + '"]');
    const find = function (name) { return document.getElementById(tool + "-" + name); };
    const empty = find("empty"), strip = find("strip"), sum = find("sum"), panel = find("file"), about = find("about");
    const form = find("form"), problems = find("problems"), status = find("status"), said = find("said");
    const goButton = find("go"), addButton = find("add"), input = find("input");

    const parts = [panel, form, own.tools].filter(Boolean); // what can't be used while busy. The form isn't always in the panel

    let file = null;     // as newFile() in shared.js makes it
    let errors = [];     // [text key, values], shown until the next change
    let busy = false;    // while making the result
    let stopping = false; // the user doesn't want it anymore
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
      const next = newFile(chosen[0], function () { return busy ? null : unlock(next); });
      next.before = before;
      file = next;
      draw();

      const code = await openFile(next, chosen[0]) || await prepare(next);
      if (file !== next) return drop(next); // another one was chosen meanwhile
      next.before = null;
      if (code === "locked") {
        drop(before);
        draw();
        return;
      }
      if (code || !opened()) {
        file = before;
        drop(next);
        errors.push([code || "errorDamaged", { name: next.name }]);
        draw();
        return;
      }
      drop(before);
      // On a laptop the user can type right away. On a phone the keyboard would hide the strip.
      const waiting = [document.body, addButton].includes(document.activeElement);
      if (own.typeFirst && waiting && isShown(section) && matchMedia("(hover: hover)").matches) own.field.focus();
    }

    async function unlock(locked) {
      const code = await tryPassword(locked) || await prepare(locked);
      if (code === "locked") return;
      if (file !== locked) return drop(locked);
      errors = [];
      if (code || !opened()) {
        file = null;
        drop(locked);
        errors.push([code || "errorDamaged", { name: locked.name }]);
        draw();
        addButton.focus();
        return;
      }
      own.field.focus();
    }

    // Until this is done too, the screen says that the file is opening.
    async function prepare(next) {
      if (!own.prepare || file !== next) return;
      next.state = "opening";
      draw();
      const code = await own.prepare(next);
      next.state = "ready";
      return code;
    }
    function drop(old) { if (old && own.drop) own.drop(old); }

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
      drop(file);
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
    function isTalking() { return busy || Boolean(result); }
    let saying = 0;
    function saySum() {
      clearTimeout(saying);
      saying = setTimeout(function () { if (!isTalking()) said.textContent = sum.textContent; }, 1000);
    }

    // -------------------------------------------------------------------------
    // 2. Drawing
    // -------------------------------------------------------------------------

    function draw() {
      const ready = Boolean(file) && file.state === "ready";
      App.setInUse(tool, Boolean(file), busy || ready && !result && Boolean(own.hasWork) && own.hasWork(file));
      empty.hidden = Boolean(file);
      strip.hidden = panel.hidden = !file;
      sum.hidden = form.hidden = !ready;
      const hadFocus = document.activeElement === goButton;
      goButton.hidden = !ready || goes() === "never";
      if (hadFocus && goButton.hidden) addButton.focus(); // or the keyboard would start at the top again
      addButton.classList.toggle("main", !file);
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

    function goes() { return own.goes && file && file.state === "ready" ? own.goes(file) : "now"; }

    function drawStatus() {
      const canStop = busy && Boolean(own.canStop) && progress.length > 1; // only when it takes long
      for (const part of parts) part.inert = busy;
      addButton.disabled = busy && !canStop;
      addButton.textContent = say(canStop ? "stop" : file ? own.texts.other : own.texts.choose);
      goButton.setAttribute("aria-disabled", String(busy || goes() === "later"));
      if (busy) status.textContent = say(progress[0], progress[1]);
      else if (result) drawResult(status, own.ready(result), result);
      else status.textContent = "";
    }

    // -------------------------------------------------------------------------
    // 3. Making
    // -------------------------------------------------------------------------

    async function go() {
      if (busy || !file || file.state !== "ready" || goes() !== "now") return;
      const stop = own.findStop && own.findStop(file);
      if (stop) {
        stop.focus();
        return;
      }

      changed();
      // The fields are switched off for now, and the keyboard focus would get lost with them.
      if (parts.some(function (part) { return part.contains(document.activeElement); })) goButton.focus();
      busy = true;
      stopping = false;
      progress = [own.texts.working];
      draw();
      const started = Date.now();
      let paused = 0;
      try {
        const { bytes, name, ...facts } = await own.make(file, async function (key, values) {
          if (stopping) throw window.PdfWork.problem("stopped");
          // Let the browser show how far it is. Only long work needs to count.
          if (Date.now() - paused <= 100) return;
          if (key && Date.now() - started > 1000) {
            progress = [key, values];
            drawStatus();
          }
          await pause();
          paused = Date.now();
        });
        result = { ...facts, ...makeResult(bytes, name) };
      } catch (error) {
        if (!stopping) errors.push([own.failed(error), { name: file.name, page: error.page }]);
      }
      busy = false;
      draw();
      if (stopping && !result) tell(own.texts.stopped || "stopped");
      if (result) status.querySelector("a").click();
    }

    // -------------------------------------------------------------------------
    // 4. Start
    // -------------------------------------------------------------------------

    function chooseFile() {
      if (busy) { // the button says "Stop" now
        stopping = true;
        return;
      }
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
      changed, draw, tell, saySum, isBusy: isTalking,
      take: takeFile, close, focus: function () { addButton.focus(); }, isMaking: function () { return busy; },
    };
  }

  App.startOneFile = startOneFile;
})();
