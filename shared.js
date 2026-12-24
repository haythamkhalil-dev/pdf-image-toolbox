// PDF & Image Toolbox: what the tools' screens have in common, so that they look and act the same.
//
// 1. Strip     drawing pages as small sheets
// 2. File      opening a file, asking for its password, and showing what to know about it
// 3. Messages  errors and the finished download
// 4. Dropping  files dragged onto the page

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;

  // make("p", "note", "Hello") gives <p class="note">Hello</p>.
  function make(tag, className, content) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (content) el.append(content);
    return el;
  }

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

  // ---------------------------------------------------------------------------
  // 1. Strip
  // ---------------------------------------------------------------------------

  const GROUP_ROOM = 12; // sheets for one group: about one line on a laptop
  const STRIP_ROOM = 48; // sheets for all groups, so what is below isn't pushed too far down

  // Decides how to draw groups with these page counts. Gives, for each group, how many pages
  // to draw at its start and end, and how many to leave out in between. Short groups stay
  // whole for as long as possible, and a long one always keeps its first and last page.
  function planStrip(counts) {
    let most = GROUP_ROOM;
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

  // Draws one group of pages the way planStrip() decided.
  function makeSheets(pages, plan) {
    const sheets = makeSheetRow();
    sheets.append(...pages.slice(0, plan.start).map(makeSheet));
    if (plan.skipped) sheets.append(makeSkipped(plan.skipped));
    if (plan.end) sheets.append(...pages.slice(-plan.end).map(makeSheet));
    return sheets;
  }
  // The caption under the sheets says the same in words.
  function makeSheetRow() {
    const row = make("span", "sheets");
    row.setAttribute("aria-hidden", "true");
    return row;
  }
  function makeSkipped(count) { return make("span", "skipped", "+" + count); }

  // For a file that isn't open yet.
  function makeUnknownSheet() {
    const sheets = makeSheetRow();
    sheets.append(make("i", "unknown"));
    return sheets;
  }

  // A sheet has the shape of its page. Very long pages are drawn shorter.
  function makeSheet(page) {
    const longest = Math.max(page.width, page.height) || 1;
    const sheet = make("i");
    sheet.style.setProperty("--w", Math.max(0.3, page.width / longest).toFixed(3));
    sheet.style.setProperty("--h", Math.max(0.3, page.height / longest).toFixed(3));
    return sheet;
  }

  // One group of the strip: its sheets, with a line and a caption under them.
  function makeGroup(sheets, kind, text, number) {
    const caption = make("span", "caption", text);
    if (number) caption.prepend(make("b", "", String(number)), " ");
    const group = make("li", "group " + kind, sheets);
    group.append(caption);
    return group;
  }

  // ---------------------------------------------------------------------------
  // 2. File
  // ---------------------------------------------------------------------------

  // A file on a screen: { name, size, source, password, bytes, state, doc, pages, notes, wrong,
  // about }. The state is "opening", "locked" or "ready". "about" holds the elements that show the file: its name
  // and facts, the notes and, for tools that open PDFs, the password form. unlock() is called
  // when a password is sent.
  function newFile(source, unlock) {
    const file = { name: source.name, size: source.size, source: source, state: "opening", pages: [], notes: [], wrong: false };
    const text = make("div", "file-text");
    const name = make("bdi", "", file.name);
    name.dir = "auto";
    const facts = make("div", "facts");
    text.append(make("div", "file-name", name), facts);
    file.about = { text, facts, lock: unlock && makeLock(unlock), notes: make("ul", "notes") };
    return file;
  }

  let lockCount = 0;
  function makeLock(unlock) {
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
    form.append(about, label, field, make("button", "button"), wrong);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      unlock();
    });
    return form;
  }

  // Reads and opens a file. Gives nothing when it worked, "locked" when it needs a password,
  // or the key of the error text.
  async function openFile(file, source) {
    try {
      file.bytes = await source.arrayBuffer();
    } catch (error) {
      return "errorUnreadable";
    }
    return openBytes(file);
  }

  async function openBytes(file, password) {
    try {
      Object.assign(file, await window.PdfWork.openPdf(file.bytes, password), { state: "ready", bytes: null, password });
    } catch (error) {
      if (error.code === "wrongPassword") return "locked";
      if (error.code === "locked") {
        file.state = "locked";
        return "locked";
      }
      return { notPdf: "errorNotPdf", noLibrary: "errorNoLibrary" }[error.code] || "errorDamaged";
    }
  }

  // Tries the password the user typed. Gives the same as openFile(), and when the file is still
  // locked, says so and puts the cursor back in the field.
  async function tryPassword(file) {
    const field = file.about.lock.querySelector("input");
    const code = field.value ? await openBytes(file, field.value) : "locked";
    file.wrong = code === "locked";
    drawFile(file);
    if (file.wrong) {
      sayAgain(file.about.lock.querySelector(".wrong"), say("wrongPassword"));
      field.select();
      field.focus();
    }
    return code;
  }

  function sizeText(bytes) {
    const mb = bytes / 1e6;
    return mb < 0.1
      ? say("sizeKB", { size: Math.max(1, Math.round(bytes / 1000)) })
      : say("sizeMB", { size: mb.toFixed(1) });
  }

  // "contract.pdf" gives "contract", without characters that a file name can't have everywhere.
  // "other" is for when nothing is left.
  function baseName(name, other) {
    const base = name.replace(/\.(pdf|png|jpe?g)$/i, "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
    return Array.from(base).slice(0, 80).join("") || other;
  }

  // Fills in the elements in file.about.
  function drawFile(file) {
    const { facts, lock, notes } = file.about;
    // An image has no pages to count.
    const pages = file.state === "opening" ? say("opening") : file.pages.length && say("pages", { n: file.pages.length });
    facts.textContent = pages ? say("fileFacts", { pages: pages, size: sizeText(file.size) }) : sizeText(file.size);

    if (lock) {
      const get = function (selector) { return lock.querySelector(selector); };
      lock.hidden = file.state !== "locked";
      get(".lock-about").textContent = say("lockedFile");
      get(".lock-label").textContent = say("password");
      get(".button").textContent = say("unlock");
      get(".wrong").textContent = file.wrong ? say("wrongPassword") : "";
      get("input").setAttribute("aria-invalid", String(file.wrong));
    }

    notes.replaceChildren(...file.notes.map(function (note) {
      return make("li", "", say("note" + note[0].toUpperCase() + note.slice(1)));
    }));
  }

  // ---------------------------------------------------------------------------
  // 3. Messages
  // ---------------------------------------------------------------------------

  // Emptied first, so that screen readers read the same message again on every try.
  function sayAgain(el, text) {
    el.textContent = "";
    el.textContent = text;
  }

  // Shows errors, given as [text key, values].
  function drawErrors(list, errors) {
    const messages = errors.map(function (error) { return say(error[0], error[1]); });
    // Only when they changed, or screen readers would read them again after every step.
    if (messages.join() === Array.from(list.children, function (li) { return li.textContent; }).join()) return;
    list.replaceChildren(...messages.map(function (message) { return make("li", "", message); }));
  }

  // A finished file, ready to download: { url, name, size }. "bytes" can also be a Blob.
  function makeResult(bytes, name) {
    const type = name.endsWith(".zip") ? "application/zip" : "application/pdf";
    const file = new Blob([bytes], { type });
    return { url: URL.createObjectURL(file), name: name, size: file.size };
  }

  // Shows a text with the download link after it.
  function drawResult(status, text, result) {
    const link = make("a", "", say("downloadAgain"));
    link.href = result.url;
    link.download = result.name;
    status.replaceChildren(text + " ", link);
  }

  // ---------------------------------------------------------------------------
  // 4. Dropping
  // ---------------------------------------------------------------------------

  // Files can be dropped anywhere on the page while the tool in "section" is open.
  function takeDrops(section, isBusy, take) {
    const hasFiles = function (event) {
      return !section.hidden && !isBusy() && event.dataTransfer && event.dataTransfer.types.includes("Files");
    };
    window.addEventListener("dragover", function (event) {
      if (hasFiles(event)) section.classList.add("dropping");
    });
    window.addEventListener("dragleave", function (event) {
      if (!event.relatedTarget) section.classList.remove("dropping"); // left the window
    });
    window.addEventListener("drop", function (event) {
      section.classList.remove("dropping");
      if (hasFiles(event)) take(event.dataTransfer.files);
    });
  }

  App.shared = {
    make, makeIcon, planStrip, makeSheets, makeSheetRow, makeSkipped, makeUnknownSheet, makeGroup,
    newFile, openFile, tryPassword, drawFile, sizeText, baseName,
    sayAgain, drawErrors, makeResult, drawResult, takeDrops,
  };
})();
