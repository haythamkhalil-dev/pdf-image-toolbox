// PDF & Image Toolbox: what the tools' screens have in common, so that they look and act the same.
//
// 1. Strip     drawing pages as small sheets
// 2. Pictures  small copies of images, and a strip of them
// 3. File      opening a file, asking for its password, and showing what to know about it
// 4. Pages     understanding "1-3, 5, 8-10", and the field for it
// 5. Messages  errors and the finished download
// 6. Dropping  files dragged onto the page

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
    rotateLeft: "M21 11H11v10h10zM15 4h-4a5 5 0 0 0-5 5v5M9.5 11L6 14.5 2.5 11",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
    earlier: "M15 5l-7 7 7 7",
    later: "M9 5l7 7-7 7",
    check: "M5 12.5l4.5 4.5L19 7.5",
    lock: "M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3",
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

  // For a strip that only shows some pages of a PDF: the first and the last one, those where something starts and ends, and as many
  // others as there is room for. "from" and "to" are the first and last page that it's about.
  function pickPages(count, from, to, most) {
    const picked = new Set([1, from, count, from + 1, to, from - 1].filter(function (page) { return page >= 1 && page <= count; }).slice(0, most));
    for (let page = 1; page <= count && picked.size < most; page++) picked.add(page);
    // A single page that is left out between two others takes no more room than its count.
    for (const page of Array.from(picked)) if (page + 2 <= count && picked.has(page + 2)) picked.add(page + 1);
    return Array.from(picked).sort(function (a, b) { return a - b; });
  }
  // One group for each of these pages, made by makePage(page), and the counts between them.
  function makePages(shown, makePage) {
    return shown.flatMap(function (page, i) {
      const from = (shown[i - 1] || page) + 1, to = page - 1;
      if (from > to) return [makePage(page)];
      const sheets = makeSheetRow();
      sheets.append(makeSkipped(to - from + 1));
      const group = makeGroup(sheets, "", say("pageRange", { n: to - from + 1, from, to }));
      group.lastChild.classList.add("missing");
      return [group, makePage(page)];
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
  // 2. Pictures
  // ---------------------------------------------------------------------------

  // Photos are far too large to show many of them at once. This also finds out whether the
  // browser can read the picture at all.
  const SMALL = 360; // the longest side, in pixels
  async function makeSmall(blob) {
    const full = await createImageBitmap(blob);
    const scale = Math.min(1, SMALL / Math.max(full.width, full.height));
    const small = make("canvas");
    small.width = Math.max(1, Math.round(full.width * scale));
    small.height = Math.max(1, Math.round(full.height * scale));
    const pen = small.getContext("2d");
    pen.imageSmoothingQuality = "high";
    pen.drawImage(full, 0, 0, small.width, small.height);
    full.close();
    return small;
  }

  // Pictures in the strip: the first ones, a count, and the last one.
  const MOST_PICTURES = 12;

  // Fills in the group of every file, and gives the groups to show. makePicture(file) draws one that
  // is open, and tellRange(from, to) gives the caption for the ones left out. addTo(file, caption) can put
  // more in the caption than the number.
  function makePictureStrip(files, makePicture, tellRange, addTo) {
    const caption = function (content) { return make("span", "caption", content); };
    files.forEach(function (file, i) {
      const pointed = file.group.classList.contains("pointed");
      file.group.className = "group" + (pointed ? " pointed" : "");
      const under = caption(make("b", "", String(i + 1)));
      if (addTo) addTo(file, under);
      file.group.replaceChildren(file.state === "ready" ? makePicture(file) : makeUnknownSheet(), under);
    });
    const groups = files.map(function (file) { return file.group; });
    if (files.length <= MOST_PICTURES) return groups;

    const from = MOST_PICTURES - 1, to = files.length - 1; // numbers of the ones left out
    const sheets = makeSheetRow();
    sheets.append(makeSkipped(to - from + 1));
    const skipped = make("li", "group", sheets);
    skipped.append(caption(tellRange(from, to)));
    return [...groups.slice(0, MOST_PICTURES - 2), skipped, groups[groups.length - 1]];
  }

  // A sheet with a picture on it. Unlike makeSheet(), it always has the exact shape.
  function makePictureSheet(page, canvas) {
    const longest = Math.max(page.width, page.height);
    const sheet = make("i", "", canvas);
    sheet.style.setProperty("--w", (page.width / longest).toFixed(3));
    sheet.style.setProperty("--h", (page.height / longest).toFixed(3));
    const sheets = makeSheetRow();
    sheets.append(sheet);
    return sheets;
  }

  // Pictures of the pages of a PDF (see pdf-pictures.js), for tools that work without them too. Puts them into file.pictures, or null
  // and a note.
  async function openPictures(file) {
    try {
      file.pictures = await window.PdfPictures.openPictures(file.source, file.password);
      // For a damaged PDF, the two libraries may not find the same pages. A wrong picture is worse than none.
      if (file.pictures.count === file.pages.length) return;
      file.pictures.close();
    } catch (error) { /* the tool still works */ }
    file.pictures = null;
    file.notes.push("noPictures");
  }

  // Draws the pages that are missing, one after the other. "wanted" is a list of { page, longest, drawn }: the page goes into the map "drawn", as a
  // canvas with this many pixels, or null when that failed. added(page, canvas, drawn) is called after each. The list can be another
  // one meanwhile: the latest counts. Gives true when this call drew something.
  async function drawPictures(file, wanted, added) {
    file.wanted = wanted;
    if (file.isDrawing || !file.pictures) return false;
    file.isDrawing = true;
    for (let next; (next = file.wanted.find(function ({ page, drawn }) { return !drawn.has(page); }));) {
      const { page, longest, drawn } = next;
      const canvas = await file.pictures.draw(page, longest).catch(function () { return null; });
      if (file.isDropped) return false;
      drawn.set(page, canvas);
      await added(page, canvas, drawn);
      if (file.isDropped) return false;
    }
    file.isDrawing = false;
    return true;
  }
  // Drops drawn pages that aren't needed anymore, when there are more than this.
  function forget(drawn, needed, most) {
    for (const [page, canvas] of drawn) {
      if (drawn.size <= most) return;
      if (needed.includes(page)) continue;
      drawn.delete(page);
      if (canvas) canvas.width = canvas.height = 0; // some browsers keep the memory otherwise
    }
  }

  // What a photo says about itself (see photo-details.js), as a list of sentences.
  function tellPhoto(facts) {
    return [["photoPlace", facts.place], ["photoTime", facts.time], ["photoCamera", facts.camera], ["photoName", facts.name], ["photoText", facts.text]]
      .filter(function (part) { return part[1]; })
      .map(function ([key, text]) { return say(key, { text: text }); });
  }

  // ---------------------------------------------------------------------------
  // 3. File
  // ---------------------------------------------------------------------------

  // A file on a screen: { name, size, source, password, bytes, state, doc, pages, notes, wrong,
  // about }. The state is "opening", "locked" or "ready". "about" holds the elements that show the file: its name
  // and facts, the notes and, for tools that open PDFs, the password form. unlock() is called
  // when a password is sent, and gives a promise.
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
    let isTrying = false; // a second click must not open the file twice
    form.addEventListener("submit", async function (event) {
      event.preventDefault();
      if (isTrying) return;
      isTrying = true;
      try { await unlock(); } finally { isTrying = false; }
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
      Object.assign(file, await window.PdfWork.openPdf(file.bytes, password), { state: "ready", bytes: null });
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
    const kb = Math.max(1, Math.round(bytes / 1000));
    return kb < 1000 ? say("sizeKB", { size: kb }) : say("sizeMB", { size: (bytes / 1e6).toFixed(1) });
  }

  // How much smaller something became, in percent. Less than 0 means that it's larger.
  function percent(now, before) {
    const saved = (1 - now / before) * 100;
    return saved > 0 ? Math.min(99, Math.round(saved)) : Math.round(saved);
  }

  // Digits that the user typed with an Arabic keyboard, such as \u0663 or \u06f3, as 0 to 9.
  function plainDigits(text) {
    return text.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, function (digit) { return digit.charCodeAt(0) & 15; });
  }

  // "contract.pdf" gives "contract", without characters that a file name can't have everywhere.
  // "other" is for when nothing is left.
  function baseName(name, other) {
    const base = name.replace(/\.(pdf|png|jpe?g|webp|gif|bmp|avif|hei[cf]|tiff?)$/i, "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
    return Array.from(base).slice(0, 80).join("") || other;
  }

  // "IMG_1.jpeg" gives "IMG_1-new.jpg", so that nobody shares the old one by mistake. "taken" has the names
  // so far: in a ZIP, no two files can have the same, and some devices see no difference between
  // "a" and "A".
  function newName(file, end, taken) {
    const base = baseName(file.name, "photo") + "-new";
    let name = base + end;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = base + "-" + i + end;
    taken.add(name.toLowerCase());
    return name;
  }

  // For an image of a kind that a tool can't use: the text key of the error. Resize images can turn some
  // of them into a JPG.
  function wrongKind(kind) { return ["WebP", "GIF", "BMP", "AVIF"].includes(kind) ? "errorConvert" : "errorOtherImage"; }

  // Fills in the elements in file.about. A tool can say more about an open file in file.tell().
  function drawFile(file) {
    const { facts, lock, notes } = file.about;
    // An image has no pages to count.
    const pages = file.state === "opening" ? say("opening") : file.pages.length && say("pages", { n: file.pages.length });
    facts.textContent = pages ? say("fileFacts", { pages: pages, size: sizeText(file.size) }) : file.tell ? file.tell() : sizeText(file.size);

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
  // 4. Pages. A range is { from, to }. One page is a range too: { from: 5, to: 5 }.
  // ---------------------------------------------------------------------------

  // Reads what the user typed, for a PDF with this many pages. Gives the ranges it understood,
  // in the same order, and the first thing that's wrong as [text key, values], or null.
  function readPages(typed, count) {
    const plain = plainDigits(typed)
      .replace(/[\u2010-\u2015\u2212]/g, "-") // all kinds of dashes
      .replace(/\s*-\s*/g, "-");
    const ranges = [];
    let wrong = null;
    // Between ranges: spaces, commas and semicolons, also the Arabic ones.
    for (const text of plain.split(/[\s,;\u060c\u061b]+/).filter(Boolean)) {
      const found = text.match(/^(\d+)(-(\d*))?$/);
      let problem = null;
      if (!found) {
        problem = ["errorPages", { text: text }];
      } else {
        const from = Number(found[1]);
        const to = found[3] ? Number(found[3]) : found[2] ? count : from; // "8-" is 8 to the end
        const missing = [from, to].find(function (page) { return page < 1 || page > count; });
        if (missing !== undefined) problem = ["errorNoPage", { page: missing, pages: count }];
        else if (from > to) problem = ["errorBackwards", { text: text, better: to + "-" + from }];
        else ranges.push({ from, to });
      }
      wrong = wrong || problem;
    }
    return { ranges, wrong };
  }

  // One PDF has each page once. Gives the ranges without pages that came before, so "1-5, 4-8"
  // becomes 1-5 and 6-8.
  function withoutRepeats(ranges) {
    const seen = new Set();
    const result = [];
    for (const { from, to } of ranges) {
      let range = null;
      for (let page = from; page <= to; page++) {
        if (seen.has(page)) { range = null; continue; }
        seen.add(page);
        if (range) range.to = page;
        else result.push(range = { from: page, to: page });
      }
    }
    return result;
  }

  function countPages(ranges) {
    return ranges.reduce(function (sum, range) { return sum + range.to - range.from + 1; }, 0);
  }

  function listPages(ranges) {
    return ranges.flatMap(function ({ from, to }) {
      return Array.from({ length: to - from + 1 }, function (_, i) { return from + i; });
    });
  }

  // "pages 11-23", or only how many when some between them are missing.
  function tellPages(numbers) {
    const n = numbers.length, from = numbers[0], to = numbers[n - 1];
    const isRange = numbers.every(function (number, i) { return number === from + i; });
    return isRange ? say("pageRange", { n, from, to }) : say("pages", { n });
  }

  // Makes a field for typing pages. What's wrong with them shows when the user leaves the field or goes on, not
  // while typing. "own" is:
  //   field, wrong   the elements for the pages and for what's wrong with them
  //   mustType()     (optional) true while an empty field is wrong too
  //   typed()        called after every change
  //   left()         called when the user leaves the field after a change
  // Gives { open(count), read(), draw(), findStop() }. open() is for a new file with this many pages, read()
  // gives what readPages() does, and findStop() shows what's wrong and gives the field, or null.
  function startPageField({ field, wrong: wrongText, mustType, typed, left }) {
    let strict = false; // show what's wrong?
    let count = 0;

    function read() {
      const { ranges, wrong } = readPages(field.value, count);
      return { ranges, wrong: wrong || (mustType && mustType() && !ranges.length ? ["errorEmpty"] : null) };
    }
    function draw() {
      const { wrong } = read();
      const text = strict && wrong ? say(wrong[0], wordPages(wrong[1])) : "";
      if (wrongText.textContent !== text) wrongText.textContent = text;
      field.setAttribute("aria-invalid", String(Boolean(text)));
    }
    function findStop() {
      strict = true;
      if (!read().wrong) return null;
      draw();
      sayAgain(wrongText, wrongText.textContent);
      return field;
    }

    field.addEventListener("input", function () {
      if (!read().wrong) strict = false;
      typed();
    });
    // An empty field is fine for now.
    field.addEventListener("change", function () {
      if (field.value.trim()) strict = true;
      left();
    });
    return {
      open: function (pages) { field.value = ""; strict = false; count = pages; },
      read, draw, findStop,
    };
  }
  // "This PDF has {pages}" needs the word too: "24 pages".
  function wordPages(values) {
    return values && values.pages ? { ...values, pages: say("pages", { n: values.pages }) } : values;
  }

  // ---------------------------------------------------------------------------
  // 5. Messages
  // ---------------------------------------------------------------------------

  // Emptied first, so that screen readers read the same message again on every try.
  function sayAgain(el, text) {
    el.textContent = "";
    el.textContent = text;
  }

  // Shows errors, given as [text key, values], as a list in this element.
  function drawErrors(holder, errors) {
    const messages = Array.from(new Set(errors.map(function (error) { return say(error[0], error[1]); }))); // each one once
    // Only when they changed, or screen readers would read them again after every step.
    if (messages.join() === Array.from(holder.querySelectorAll("li"), function (li) { return li.textContent; }).join()) return;
    const list = make("ul");
    list.append(...messages.map(function (message) { return make("li", "", message); }));
    holder.replaceChildren(...messages.length ? [list] : []);
  }

  // A finished file, ready to download: { url, name, size, file }. "bytes" can also be a Blob.
  function makeResult(bytes, name) {
    const type = { zip: "application/zip", jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[name.split(".").pop()] || "application/pdf";
    const file = new File([bytes], name, { type });
    return { url: URL.createObjectURL(file), name: name, size: file.size, file };
  }

  // Shows a text with the download link after it, and a button for sending the file with another app where the device can do that.
  // Most can't share a ZIP.
  function drawResult(status, text, result) {
    const link = make("a", "", say("downloadAgain"));
    link.href = result.url;
    link.download = result.name;
    status.replaceChildren(text + " ", link);

    const wish = { files: [result.file] };
    if (!navigator.canShare || !navigator.canShare(wish)) return;
    const button = make("button", "link", say("share"));
    button.type = "button";
    button.addEventListener("click", function () {
      navigator.share(wish).catch(function (error) {
        if (error.name === "AbortError") return; // the user changed their mind
        link.focus(); // it didn't work, so downloading is what's left
        button.remove();
      });
    });
    status.append(" ", button);
  }

  // For long work: lets the browser show how far it is, and react to the user.
  // A timer runs once a second in a tab in the background, and later once a minute. Messages don't have to wait.
  function pause() {
    return new Promise(function (done) {
      if (!document.hidden) {
        setTimeout(done, 20);
        return;
      }
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = function () { port1.close(); done(); };
      port2.postMessage(null);
    });
  }

  // ---------------------------------------------------------------------------
  // 6. Dropping
  // ---------------------------------------------------------------------------

  // Is it on the page? What it's in can be hidden too.
  function isShown(el) { return el.getClientRects().length > 0; }

  // Files can be dropped anywhere on the page while "section" is shown.
  function takeDrops(section, isBusy, take) {
    const hasFiles = function (event) {
      return isShown(section) && !isBusy() && event.dataTransfer && event.dataTransfer.types.includes("Files");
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
    make, makeIcon, planStrip, pickPages, makePages, makeSheets, makeSheetRow, makeSkipped, makeUnknownSheet, makeGroup,
    makeSmall, makePictureStrip, makePictureSheet, openPictures, drawPictures, forget, tellPhoto,
    newFile, openFile, tryPassword, drawFile, sizeText, percent, plainDigits, baseName, newName, wrongKind,
    readPages, withoutRepeats, countPages, listPages, tellPages, startPageField,
    sayAgain, drawErrors, makeResult, drawResult, pause, isShown, takeDrops,
  };
})();
