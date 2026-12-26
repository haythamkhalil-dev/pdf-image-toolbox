// PDF & Image Toolbox: the PDF to images screen. pdf-pictures.js draws the pages, resize-work.js saves them, and
// one-file.js has the file, the messages and the buttons, the same as in Split.
//
// 1. Sizes    how large the image of a page is
// 2. Choices  which pages, and what the images should be like
// 3. Drawing  the strip, with small pictures of the new images
// 4. Making   the images
// 5. Start

(function () {
  "use strict";

  const App = window.Toolbox;

  // ---------------------------------------------------------------------------
  // 1. Sizes
  // ---------------------------------------------------------------------------

  const SHORT_SIDE = 0.4;   // of the longest side. The same as in resize-work.js, for the same reason
  const MOST_AREA = 16e6;   // pixels. Some phones can't draw more at once
  const MOST_SIDE = 16000;

  // Gives how many pixels the longest side of a page gets: { longest, isLong }. "most" is the size that the user chose.
  // A page has no pixels of its own, so small ones become larger too. Very long ones get more, or their text
  // couldn't be read.
  App.planPage = function ({ width, height }, most) {
    const longest = Math.max(width, height), shortest = Math.min(width, height);
    const usual = most / longest, readable = most * SHORT_SIDE / shortest;
    const scale = Math.min(Math.max(usual, readable), Math.sqrt(MOST_AREA / (width * height)), MOST_SIDE / longest);
    return { longest: Math.max(1, Math.round(longest * scale)), isLong: readable > usual };
  };

  // For tests.js. tests.html has no such screen, so nothing starts there.
  if (!document.getElementById("export-form")) return;

  const say = App.say;
  const {
    makeSheetRow, makeSkipped, makeGroup, makePictureSheet, drawFile, sizeText, baseName, withoutRepeats, listPages, startPageField,
  } = App.shared;

  const find = function (name) { return document.getElementById("export-" + name); };
  const strip = find("strip"), sum = find("sum"), field = find("pages"), size = find("size"), format = find("format");

  // ---------------------------------------------------------------------------
  // 2. Choices
  // ---------------------------------------------------------------------------

  // The numbers of the pages to use. Nothing typed means all of them, and what can't be read gives none.
  function readNumbers(file) {
    const { ranges, wrong } = pages.read();
    if (!ranges.length && !wrong) return file.pages.map(function (_, i) { return i + 1; });
    return listPages(withoutRepeats(ranges));
  }

  // ---------------------------------------------------------------------------
  // 3. Drawing
  // ---------------------------------------------------------------------------

  const MOST_PICTURES = 12; // in the strip: the first ones, a count, and the last one
  const SMALL = 256;        // pixels
  const MOST_KEPT = 60;     // small pictures of pages that aren't in the strip anymore

  // Besides what newFile() gives, a file has "pictures" (the open PDF, see pdf-pictures.js) and "small" (a canvas for
  // each page that was drawn so far, or null when that failed).
  let shown = new Map(); // the pages in the strip: their number, and the sheet

  function draw(file) {
    const numbers = readNumbers(file);
    drawStrip(file, numbers);
    sum.textContent = numbers.length ? say("sumImages", { n: numbers.length, kind: format.value }) : "";
    pages.draw();

    const isLong = numbers.some(function (number) { return App.planPage(file.pages[number - 1], Number(size.value)).isLong; });
    file.notes = [file.isDamaged && "incomplete", file.lacksText && "lackingText", isLong && "long"].filter(Boolean);
    drawFile(file);
    drawSmall(file);
  }

  function drawStrip(file, numbers) {
    const isShort = numbers.length <= MOST_PICTURES;
    const first = isShort ? numbers : numbers.slice(0, MOST_PICTURES - 2);
    shown = new Map();
    const groups = first.map(function (number) { return makePage(file, number); });
    if (!isShort) {
      const skipped = numbers.slice(first.length, -1);
      const sheets = makeSheetRow();
      sheets.append(makeSkipped(skipped.length));
      groups.push(makeGroup(sheets, "", tellPages(skipped)), makePage(file, numbers[numbers.length - 1]));
    }
    strip.replaceChildren(...groups);
  }

  function makePage(file, number) {
    const sheets = makePictureSheet(file.pages[number - 1], file.small.get(number));
    shown.set(number, sheets.firstChild);
    return makeGroup(sheets, "", "", number);
  }

  // "pages 11-23", or only how many when some between them are missing.
  function tellPages(numbers) {
    const n = numbers.length, from = numbers[0], to = numbers[n - 1];
    const isRange = numbers.every(function (number, i) { return number === from + i; });
    return isRange ? say("pageRange", { n, from, to }) : say("pages", { n });
  }

  // Draws the small pictures that are missing, one after the other.
  async function drawSmall(file) {
    if (file.isDrawing) return;
    file.isDrawing = true;
    const next = function () {
      return Array.from(shown.keys()).find(function (number) { return !file.small.has(number); });
    };
    for (let number; !file.isDropped && (number = next());) {
      const canvas = await file.pictures.draw(number, SMALL).catch(function () { return null; });
      if (file.isDropped) return;
      file.small.set(number, canvas);
      if (canvas && shown.has(number)) shown.get(number).replaceChildren(canvas);
    }
    file.isDrawing = false;
    for (const number of file.small.keys()) {
      if (file.small.size <= MOST_KEPT) break;
      if (!shown.has(number)) file.small.delete(number);
    }
    if (!file.isDropped && file.pictures.lacksText()) noticeText(file);
  }

  function noticeText(file) {
    if (file.lacksText) return;
    file.lacksText = true;
    screen.draw();
  }

  // ---------------------------------------------------------------------------
  // 4. Making
  // ---------------------------------------------------------------------------

  const QUALITY = 0.9; // of JPG. Text gets smudges around it with less

  async function makeImages(file, onStep) {
    const numbers = readNumbers(file), kind = format.value, most = Number(size.value), total = numbers.length;
    const base = baseName(file.name, "file"), end = "." + kind.toLowerCase();
    // The PDF is opened once more for this, because the one for the strip makes large images small.
    const { images, lacksText } = await window.PdfPictures.savePages(file.source, file.password, {
      numbers, kind, quality: QUALITY, longest: function (shape) { return App.planPage(shape, most).longest; },
    }, function (n) { return onStep("exporting", { n, total }); });
    if (lacksText) noticeText(file);

    // The same number of digits for all, or a ZIP would show page 10 before page 2.
    const digits = total > 1 ? String(Math.max(...numbers)).length : 1;
    const made = images.map(function ({ blob }, i) { return [base + "-page-" + String(numbers[i]).padStart(digits, "0") + end, blob]; });
    if (made.length === 1) return { bytes: made[0][1], name: made[0][0], images: 1 };
    return { bytes: await window.PdfWork.makeZip(made), name: base + "-images.zip", images: made.length };
  }

  // ---------------------------------------------------------------------------
  // 5. Start
  // ---------------------------------------------------------------------------

  const pages = startPageField({ field, wrong: find("wrong"), typed: change, left: function () { screen.draw(); } });

  const screen = App.startOneFile("export", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "exportWorking", manyFiles: "errorOnePdf" },
    field,
    canStop: true,
    prepare: async function (file) {
      file.isDamaged = file.notes.includes("incomplete"); // the other notes are about a new PDF
      file.doc = null; // it takes a lot of memory, and only its pages are needed here
      file.small = new Map();
      try {
        file.pictures = await window.PdfPictures.openPictures(file.source, file.password);
      } catch (error) {
        return { noLibrary: "errorNoLibrary", unreadable: "errorUnreadable" }[error.code] || "errorNoPictures";
      }
      // For a damaged PDF, the two libraries may not find the same pages. Here the one that draws them counts.
      const { count } = file.pictures;
      if (count === file.pages.length) return;
      file.isDamaged = true;
      file.pages = Array.from({ length: count }, function (_, i) { return file.pages[i] || file.pages[0]; });
    },
    opened: function (file) { pages.open(file.pages.length); },
    drop: function (file) {
      file.isDropped = true;
      if (file.pictures) file.pictures.close();
    },
    draw,
    findStop: function () { return pages.findStop(); },
    make: makeImages,
    ready: function (result) {
      return result.images === 1
        ? say("imageReady", { size: sizeText(result.size) })
        : say("zipReady", { pdfs: say("imagesCount", { n: result.images }), size: sizeText(result.size) });
    },
    failed: function (error) {
      if (error.code === "blocked") return "errorBlocked";
      if (error.page) return "errorExport";
      return { noLibrary: "errorNoZip", unreadable: "errorUnreadable" }[error.code] || "errorExportAll";
    },
  });

  function change() {
    screen.changed();
    screen.draw();
    screen.saySum();
  }
  size.addEventListener("change", change);
  format.addEventListener("change", change);
})();
