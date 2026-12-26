// PDF & Image Toolbox: the Watermark screen. watermark-work.js writes the text, pdf-pictures.js draws the pages, and one-file.js has
// the file, the messages and the buttons, the same as in Split.
//
// 1. Choices   the text, how it should look, and which pages get it
// 2. Drawing   one large page with the text on it, and small ones
// 3. Start

(function () {
  "use strict";

  const App = window.Toolbox;

  // tests.html has no such screen, so nothing starts there.
  if (!document.getElementById("watermark-form")) return;

  const say = App.say, Work = window.WatermarkWork;
  const {
    make, pickPages, makePages, makeGroup, makePictureSheet, openPictures, drawPictures, forget, drawFile, sizeText, baseName, withoutRepeats, listPages, startPageField, sayAgain,
  } = App.shared;

  const find = function (name) { return document.getElementById("watermark-" + name); };
  const strip = find("strip"), sum = find("sum"), form = find("form"), words = find("text"), wordsWrong = find("text-wrong"), field = find("pages");
  const size = find("size"), color = find("color"), strength = find("strength"), images = find("images"), imagesLine = find("images-line");
  const patterns = Array.from(form.querySelectorAll('[name="pattern"]')), ready = Array.from(form.querySelectorAll(".ready button"));

  // ---------------------------------------------------------------------------
  // 1. Choices
  // ---------------------------------------------------------------------------

  // What the user asked for, as addWatermark() needs it. No page gets the text when the pages can't be read.
  function readWish(file) {
    const { ranges, wrong } = pages.read();
    return {
      text: words.value.trim(), size: size.value, color: color.value, strength: strength.value,
      pattern: patterns.find(function (radio) { return radio.checked; }).value,
      pages: ranges.length ? listPages(withoutRepeats(ranges)) : wrong ? [] : file.pages.map(function (_, i) { return i + 1; }),
    };
  }

  // Until the user types something, the text is the first one of those to choose from, in the language of the page.
  let isTyped = false;
  let isStrict = false; // show that the text is missing?
  function drawWords() {
    if (!isTyped) words.value = ready[0].textContent;
    const text = isStrict && !words.value.trim() ? say("errorNoText") : "";
    if (wordsWrong.textContent !== text) wordsWrong.textContent = text;
    words.setAttribute("aria-invalid", String(Boolean(text)));
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  const isNarrow = matchMedia("(max-width: 759px)");
  function mostSheets() { return isNarrow.matches ? 3 : 5; } // with the large page, in one line
  const SMALL = 360, LARGE = 1100; // pixels of the longest side
  const MOST_KEPT = 24;            // small pictures of pages that aren't in the strip anymore

  // Besides what newFile() gives, a file has "pictures" (the open PDF, or null when it can't be drawn), and two maps with the pages drawn
  // so far, without the text: "small", and "large" for the large page.
  let took = 0; // milliseconds, for the last time
  function draw(file) {
    const started = performance.now();
    drawWords();
    pages.draw();
    const wish = readWish(file), marked = new Set(wish.text ? wish.pages : []), list = wish.pages.slice().sort(function (a, b) { return a - b; });
    const from = list[0] || 1, count = file.pages.length;
    const shown = pickPages(count, from, list[list.length - 1] || 1, mostSheets());
    if (shown[0] === from) shown.shift(); // the large one is enough

    const makePage = function (page, drawn, longest, kind) {
      const shape = file.pages[page - 1], sheets = makePictureSheet(shape, paint(shape, drawn.get(page), longest, marked.has(page) && wish));
      return makeGroup(sheets, kind, kind ? say("pageNow", { n: page }) : "", kind ? "" : page);
    };
    strip.replaceChildren(makePage(from, file.large.get(from) ? file.large : file.small, LARGE, "whole"),
      ...makePages(shown, function (page) { return makePage(page, file.small, SMALL, ""); }));

    sum.textContent = marked.size ? say("sumMarked", { n: marked.size }) : "";
    imagesLine.hidden = !file.pictures;
    file.notes = [...file.first.map(function (note) { return note !== "attachments" && note !== "keptFiles" ? note : images.checked ? "attachments" : "keptFiles"; }), images.checked && file.lacksText && "lackingText"].filter(Boolean);
    drawFile(file);
    drawMissing(file, shown, from);
    took = performance.now() - started;
  }

  // A page as it will be. White until its picture is there, or when it can't be drawn.
  function paint(shape, picture, longest, wish) {
    const canvas = make("canvas"), scale = longest / Math.max(shape.width, shape.height), pen = canvas.getContext("2d");
    canvas.width = Math.max(1, Math.round(shape.width * scale));
    canvas.height = Math.max(1, Math.round(shape.height * scale));
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    if (picture) pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
    if (wish) Work.paintText(canvas, shape, wish);
    return canvas;
  }

  async function drawMissing(file, shown, looked) {
    const { small, large } = file, asSmall = function (page) { return { page, longest: SMALL, drawn: small }; };
    const hasDrawn = await drawPictures(file, [asSmall(looked), { page: looked, longest: LARGE, drawn: large }, ...shown.map(asSmall)], async function () {
      if (file.pictures.lacksText()) file.lacksText = true;
      screen.draw();
    });
    if (!hasDrawn) return;
    forget(small, file.wanted.map(function (one) { return one.page; }), MOST_KEPT);
    forget(large, [file.wanted[0].page], 1);
  }

  // ---------------------------------------------------------------------------
  // 3. Start
  // ---------------------------------------------------------------------------

  const pages = startPageField({ field, wrong: find("wrong"), typed: change, left: function () { screen.draw(); } });

  const screen = App.startOneFile("watermark", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "savingDetails", manyFiles: "errorOnePdf", stopped: "stoppedPdf" },
    field: words,
    canStop: true,
    prepare: async function (file) {
      if (window.CompressWork.isBlocked()) return "errorBlocked"; // the letters are read from a picture
      file.pages = file.doc.getPages().map(function (page) { return window.NumbersWork.seePage(window.PDFLib, page); });
      file.notes = [...file.notes, ...window.PdfDetails.readMarks(file.doc)];
      file.doc = null; // it takes a lot of memory, and only its pages are needed here
      file.small = new Map();
      file.large = new Map();
      await Promise.all([openPictures(file), Work.loadFonts("a\u0635")]);
      file.first = file.notes;
    },
    opened: function (file) {
      pages.open(file.pages.length);
      images.checked = isStrict = false;
    },
    drop: function (file) {
      file.isDropped = true;
      if (file.pictures) file.pictures.close();
    },
    draw,
    findStop: function () {
      if (words.value.trim()) return pages.findStop();
      isStrict = true;
      drawWords();
      sayAgain(wordsWrong, wordsWrong.textContent);
      return words;
    },
    make: async function (file, onStep) {
      const bytes = await file.source.arrayBuffer().catch(function () { throw window.PdfWork.problem("unreadable"); });
      const count = file.pages.length, name = baseName(file.name, "file") + "-watermark.pdf";
      const pdf = await Work.addWatermark(bytes, file.password, readWish(file), onStep);
      if (!images.checked || !file.pictures) return { bytes: pdf, name, pages: count };
      const made = await Work.turnIntoImages(pdf, count, function (n, total) { return onStep("exporting", { n, total }); });
      file.lacksText = file.lacksText || made.lacksText;
      return { bytes: made.pdf, name, pages: count };
    },
    ready: function (result) { return say("pdfReady", { pages: say("pages", { n: result.pages }), size: sizeText(result.size) }); },
    failed: function (error) { return { noLibrary: "errorNoLibrary", unreadable: "errorUnreadable", blocked: "errorBlocked" }[error.code] || "errorWatermark"; },
  });

  function change() {
    screen.changed();
    screen.draw();
    screen.saySum();
  }
  // On a slow phone, the page waits for a pause in the typing, so that the letters in the field don't.
  const SLOW = 60, PAUSE = 150; // milliseconds
  let waiting = 0;
  words.addEventListener("input", function () {
    isTyped = true;
    screen.changed();
    clearTimeout(waiting);
    waiting = setTimeout(function () {
      screen.draw();
      screen.saySum();
    }, took > SLOW ? PAUSE : 0);
  });
  words.addEventListener("change", function () {
    isStrict = true;
    screen.draw();
  });
  for (const button of ready) {
    button.addEventListener("click", function () {
      isTyped = true;
      words.value = button.textContent;
      change();
    });
  }
  for (const el of [size, color, strength, images, ...patterns]) el.addEventListener("change", change);
})();
