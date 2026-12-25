// PDF & Image Toolbox: the Compress PDF screen. compress-work.js does the work, and one-file.js has the file, the messages and
// the buttons, the same as in Split.
//
// All three qualities are made right away, because opening the images takes most of the time. So their sizes are the real
// ones, not guesses, and the user can choose the one that is small enough.
//
// 1. Work     making the new PDFs
// 2. Drawing  a piece of a page before and after, the sizes, and why it doesn't get smaller
// 3. Start

(function () {
  "use strict";

  const App = window.Toolbox;

  // tests.html has no such screen, so nothing starts there.
  if (!document.getElementById("compress-form")) return;

  const say = App.say;
  const { make, planStrip, makeSheets, makeGroup, drawFile, sizeText, percent, baseName, pause } = App.shared;

  const find = function (name) { return document.getElementById("compress-" + name); };
  const strip = find("strip"), sum = find("sum"), hint = find("look"), levels = find("levels"), radios = Array.from(levels.querySelectorAll("input"));

  function chosen() { return radios.findIndex(function (radio) { return radio.checked; }); }

  // ---------------------------------------------------------------------------
  // 1. Work
  // ---------------------------------------------------------------------------

  // Besides what newFile() gives, a file has "done" (what compressPdf() gives), "look" (the same piece of a page before and
  // after), "progress" ([text key, values]) and "hasFailed".
  async function work(file) {
    let paused = Date.now();
    try {
      const read = file.source.arrayBuffer().catch(function () { throw window.PdfWork.problem("unreadable"); });
      file.done = await window.CompressWork.compressPdf(await read, file.password, async function (n, total) {
        if (file.isDropped) throw window.PdfWork.problem("stopped");
        if (total) file.progress = ["compressing", { n, total }];
        if (Date.now() - paused <= 100) return;
        drawProgress(file);
        await pause();
        paused = Date.now();
      }, function (look) {
        file.look = look;
        if (!file.isDropped) draw(file);
      });
    } catch (error) {
      if (file.isDropped) return;
      file.hasFailed = true;
      screen.take([], [[{ unreadable: "errorUnreadable", noLibrary: "errorNoLibrary" }[error.code] || "errorCompress", { name: file.name }]]);
      return;
    }
    if (file.isDropped) return;
    screen.draw();
    screen.saySum();
  }

  // How much smaller the new PDF is, in percent. For less than one, changing it isn't worth it.
  function saved(file, level) { return percent(file.done.pdfs[level].size, file.size); }

  async function save(file) {
    const pdf = file.done.pdfs[chosen()], pages = file.pages.length;
    await window.CompressWork.checkPdf(pdf, pages);
    return { bytes: pdf, name: baseName(file.name, "file") + "-small.pdf", pages };
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  function draw(file) {
    const level = chosen(), { done, look } = file;
    drawStrip(file, level);
    hint.hidden = !look;
    hint.textContent = look ? say("lookHint", { page: look.page }) : "";
    sum.hidden = Boolean(file.hasFailed);
    if (done) {
      sum.textContent = tellSum(file, level);
      levels.hidden = !done.changed.some(Boolean); // without photos or scans, all three would be the same
    } else {
      drawProgress(file);
    }
    radios.forEach(function (radio, i) {
      const size = radio.closest("label").querySelector(".level-size");
      size.textContent = !done ? "\u2026" : saved(file, i) < 1 ? say("notSmaller") : sizeText(done.pdfs[i].size);
    });

    file.notes = [...file.first, ...done ? tellWhy(file, level) : []];
    drawFile(file);
  }

  function drawProgress(file) {
    sum.textContent = say(...file.progress || ["compressWorking"]);
    levels.hidden = file.hasFailed || !file.progress; // is there an image at all?
  }

  function drawStrip(file, level) {
    const { done, look } = file;
    const size = done && Math.min(file.size, done.pdfs[level].size);
    const after = done ? say("sizeAfter", { size: sizeText(size) }) : file.hasFailed ? "" : say("imageWorking");
    strip.classList.toggle("looks", Boolean(look));
    if (look) {
      strip.replaceChildren(makePiece(look.before, say("sizeBefore", { size: sizeText(file.size) }), 1), makePiece(look.after[level], after, done && size / file.size));
      return;
    }
    const group = makeGroup(makeSheets(file.pages, planStrip([file.pages.length])[0]), "", after);
    if (done) showSize(group, size / file.size);
    strip.replaceChildren(group);
  }

  // The line under it stands for the old file, and its thick part for this one, as in Resize images.
  function makePiece(canvas, text, part) {
    const holder = make("span", "look", canvas);
    holder.setAttribute("aria-hidden", "true"); // the sentence below says the same
    const group = makeGroup(holder, "", text);
    if (part) showSize(group, part);
    return group;
  }
  function showSize(group, part) {
    const caption = group.querySelector(".caption");
    caption.classList.add("sized");
    caption.style.setProperty("--part", part.toFixed(3));
  }

  function tellSum(file, level) {
    const less = saved(file, level);
    if (less >= 1) return say("sumPdfSmaller", { percent: less, size: sizeText(file.done.pdfs[level].size), old: sizeText(file.size) });
    return say(isUseless(file) ? "sumNotSmaller" : "sumLowerQuality");
  }
  function isUseless(file) { return radios.every(function (_, i) { return saved(file, i) < 1; }); }

  // Notes about the new PDF, and why it doesn't get much smaller.
  function tellWhy(file, level) {
    const { marks, failed, changed, parts } = file.done;
    const part = function (name) { return parts[name] / file.size; };
    const isLittle = saved(file, level) < 25;
    return [
      ...marks,
      failed && "largeImages",
      isLittle && part("other") > 0.2 && "otherImages",
      isLittle && part("images") < 0.3 && "mostlyText",
      isLittle && part("images") - part("other") > 0.5 && !changed[level] && "smallImages",
    ].filter(Boolean);
  }

  // ---------------------------------------------------------------------------
  // 3. Start
  // ---------------------------------------------------------------------------

  const screen = App.startOneFile("compress", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "savingDetails", manyFiles: "errorOnePdf" },
    field: find("go"),
    prepare: async function (file) {
      if (window.CompressWork.isBlocked()) return "errorBlocked";
      file.doc = null; // it takes a lot of memory, and only its pages are needed here
      file.first = file.notes.map(function (note) { return note === "attachments" ? "keptFiles" : note; });
    },
    opened: work,
    drop: function (file) { file.isDropped = true; },
    draw,
    goes: function (file) { return file.hasFailed || file.done && saved(file, chosen()) < 1 ? "never" : file.done ? "now" : "later"; },
    make: save,
    ready: function ({ pages, size }) { return say("pdfReady", { pages: say("pages", { n: pages }), size: sizeText(size) }); },
    failed: function () { return "errorCompress"; },
  });

  levels.addEventListener("change", function () {
    screen.changed();
    screen.draw();
    screen.saySum();
  });
})();
