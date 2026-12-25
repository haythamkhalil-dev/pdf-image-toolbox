// PDF & Image Toolbox: the Page numbers screen. numbers-work.js writes the numbers, pdf-pictures.js draws the pages, and
// one-file.js has the file, the messages and the buttons, the same as in Split.
//
// 1. Choices   what the numbers should be like, and which pages get one
// 2. Drawing   a piece of a page with its number, and small pictures of the pages
// 3. Pictures  drawing the pages, one after the other
// 4. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const { plainDigits } = App.shared;

  // ---------------------------------------------------------------------------
  // 1. Choices
  // ---------------------------------------------------------------------------

  // The number for the first page, or null when something else was typed.
  App.readFirst = function (typed) {
    const text = plainDigits(typed.trim());
    return /^\d{1,6}$/.test(text) ? Number(text) : null;
  };

  // Which pages the strip shows: the first and the last one, where the numbers start and end, and as many others as there is
  // room for. "from" and "to" are the first and last page with a number.
  App.pickPages = function (count, from, to, most) {
    const picked = new Set([1, from, count, from + 1, to, from - 1].filter(function (page) { return page >= 1 && page <= count; }).slice(0, most));
    for (let page = 1; page <= count && picked.size < most; page++) picked.add(page);
    // A single page that is left out between two others takes no more room than its count.
    for (const page of Array.from(picked)) if (page + 2 <= count && picked.has(page + 2)) picked.add(page + 1);
    return Array.from(picked).sort(function (a, b) { return a - b; });
  };

  // For tests.js. tests.html has no such screen, so nothing starts there.
  if (!document.getElementById("numbers-form")) return;

  const say = App.say, Work = window.NumbersWork;
  const {
    make, makeSmall, makeSheetRow, makeSkipped, makeGroup, makePictureSheet, drawFile, sizeText, baseName, withoutRepeats, listPages, startPageField, sayAgain,
  } = App.shared;

  const find = function (name) { return document.getElementById("numbers-" + name); };
  const strip = find("strip"), sum = find("sum"), form = find("form"), style = find("style"), size = find("size");
  const first = find("first"), firstWrong = find("first-wrong"), field = find("pages"), skip = find("skip"), skipLine = find("skip-line");
  const places = Array.from(form.querySelectorAll('[name="place"]'));

  // What the user asked for, as addNumbers() needs it, with "numbers" (see countOn), "total" and "isWrong". No page gets a number when
  // what was typed can't be read.
  function readWish(file) {
    const { ranges, wrong } = pages.read();
    const typed = ranges.length ? listPages(withoutRepeats(ranges)) : wrong ? [] : file.pages.map(function (_, i) { return i + 1; });
    const chosen = typed.filter(function (page) { return page > 1 || !skip.checked; });
    const from = App.readFirst(first.value);
    const wish = {
      pages: from === null ? [] : chosen, first: from, style: style.value, points: Number(size.value),
      place: places.find(function (radio) { return radio.checked; }).value,
    };
    const numbers = Work.countOn(wish.pages, from);
    return { ...wish, numbers, total: Array.from(numbers.values()).pop(), isWrong: Boolean(wrong) || from === null };
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  const MOST_SHEETS = 4; // one line on a laptop, beside the piece
  const LOOK = { width: 260, height: 124, sharp: 2.8 }; // of the piece: points on an A4 page, and pixels for each of them

  // Besides what newFile() gives, a file has "font" (see numbers-work.js), "pictures" (the open PDF, or null when it can't be
  // drawn), and three maps with the pages drawn so far: "small", "tiny" (a copy of it for the strip) and "large" for the piece.
  function draw(file) {
    const wish = readWish(file), { numbers } = wish;
    const list = Array.from(numbers.keys()), from = list[0] || 1, to = list[list.length - 1] || 1;
    const shown = App.pickPages(file.pages.length, from, to, MOST_SHEETS);

    // A page that already has something in this place is the one to look at.
    const taken = shown.find(function (page) { return numbers.has(page) && isTaken(file, page, wish); });
    const looked = taken || (numbers.size ? from : null);
    strip.replaceChildren(...looked ? [makePiece(file, looked, wish)] : [], ...makePages(file, shown, wish));

    sum.textContent = numbers.size ? say("sumNumbers", { n: numbers.size, from: numbers.get(from), to: wish.total }) : wish.isWrong ? "" : say("sumNoNumbers");
    if (taken) sum.append(" " + say("numberTaken", { page: taken }));
    skipLine.hidden = file.pages.length < 2; // the only page isn't a cover
    pages.draw();
    drawFirst();
    drawFile(file);
    drawPictures(file, shown, looked);
  }

  // The small pictures. A mark is where the number goes, and the caption is the number itself.
  function makePages(file, shown, wish) {
    const digits = wish.style.startsWith("eastern") ? "eastern" : "number";
    return shown.flatMap(function (page, i) {
      const sheets = makePictureSheet(file.pages[page - 1], file.tiny.get(page) || "");
      const number = wish.numbers.get(page), group = makeGroup(sheets, "", number === undefined ? "\u2013" : "");
      if (number !== undefined) {
        group.querySelector(".caption").append(make("b", "", Work.tellNumber(digits, number)));
        sheets.firstChild.append(makeMark(file.pages[page - 1], findSpot(file, page, wish)));
      }
      const gap = page - (shown[i - 1] || page) - 1;
      return gap > 0 ? [makeGap(page - gap, page - 1), group] : [group];
    });
  }
  function makeGap(from, to) {
    const sheets = makeSheetRow();
    sheets.append(makeSkipped(to - from + 1));
    return makeGroup(sheets, "", say("pageRange", { n: to - from + 1, from, to }));
  }
  function makeMark(page, spot) {
    const mark = make("b", "spot"), set = function (name, part) { mark.style.setProperty(name, (part * 100).toFixed(2) + "%"); };
    set("--x", (spot.x + spot.width / 2) / page.width);
    set("--y", 1 - (spot.y + spot.height / 2) / page.height);
    set("--w", spot.width / page.width);
    set("--h", spot.height / page.height);
    return mark;
  }

  function tell(page, wish) { return Work.tellNumber(wish.style, wish.numbers.get(page), wish.total); }
  function findSpot(file, page, wish) {
    return Work.findSpot(file.pages[page - 1], wish.place, wish.points, Work.measure(Work.findShapes(file.font, wish.style, tell(page, wish))));
  }
  function isTaken(file, page, wish) {
    const canvas = file.small.get(page);
    return Boolean(canvas) && Work.isTaken(canvas, file.pages[page - 1], findSpot(file, page, wish));
  }

  // A real piece of a page, enlarged, with its number the way it will be in the PDF.
  function makePiece(file, page, wish) {
    const shape = file.pages[page - 1], spot = findSpot(file, page, wish), unit = Math.min(shape.width, shape.height) / 595;
    const wide = Math.min(shape.width, LOOK.width * unit), tall = Math.min(shape.height, LOOK.height * unit);
    const left = Math.max(0, Math.min(spot.x + (spot.width - wide) / 2, shape.width - wide));
    const top = wish.place.startsWith("top") ? 0 : shape.height - tall;
    const sharp = LOOK.sharp / unit, canvas = make("canvas");
    canvas.width = Math.round(wide * sharp);
    canvas.height = Math.round(tall * sharp);

    const pen = canvas.getContext("2d");
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    const picture = file.large.get(page) || file.small.get(page);
    if (picture) {
      const scale = picture.width / shape.width;
      pen.drawImage(picture, left * scale, top * scale, wide * scale, tall * scale, 0, 0, canvas.width, canvas.height);
    }
    // The same font as in the PDF.
    pen.font = spot.size * sharp + "px Plex";
    pen.direction = Work.STYLES[wish.style].isArabic ? "rtl" : "ltr";
    pen.textAlign = "left";
    pen.lineJoin = "round";
    pen.lineWidth = spot.size * sharp * Work.HALO;
    pen.strokeStyle = "#ffffff";
    pen.fillStyle = "#000000";
    const at = [tell(page, wish), (spot.x - left) * sharp, (shape.height - spot.y - top) * sharp];
    pen.strokeText(...at);
    pen.fillText(...at);

    const holder = make("span", "look", canvas);
    holder.setAttribute("aria-hidden", "true"); // the sentence below says the same
    return makeGroup(holder, "piece", say("lookHint", { page }));
  }

  // What's wrong with the first number shows when the user leaves the field or goes on, not while typing.
  let isStrict = false;
  function drawFirst() {
    const isWrong = isStrict && App.readFirst(first.value) === null, text = isWrong ? say("errorFirst") : "";
    if (firstWrong.textContent !== text) firstWrong.textContent = text;
    first.setAttribute("aria-invalid", String(isWrong));
    // The chosen place shows the number too.
    const number = App.readFirst(first.value);
    const shown = number === null ? "" : Work.tellNumber(style.value.startsWith("eastern") ? "eastern" : "number", number);
    for (const radio of places) radio.nextElementSibling.textContent = radio.checked ? shown : "";
  }

  // ---------------------------------------------------------------------------
  // 3. Pictures
  // ---------------------------------------------------------------------------

  const SMALL = 600;       // pixels. Enough to see whether there is something where the number goes
  const MOST_KEPT = 24;    // small pictures of pages that aren't in the strip anymore
  const MOST_AREA = 12e6;  // pixels of a large one, for very long pages

  // Draws the pictures that are missing. "shown" and "looked" can change meanwhile, so the file keeps the latest.
  async function drawPictures(file, shown, looked) {
    file.wanted = { shown, looked };
    if (file.isDrawing || !file.pictures) return;
    file.isDrawing = true;
    for (let next; !file.isDropped && (next = findMissing(file));) {
      const { page, longest, drawn } = next;
      const canvas = await file.pictures.draw(page, longest).catch(function () { return null; });
      if (file.isDropped) return;
      drawn.set(page, canvas);
      if (canvas && drawn === file.small) file.tiny.set(page, await makeSmall(canvas));
      if (file.isDropped) return;
      screen.draw();
    }
    file.isDrawing = false;
    forget(file.small, file.wanted.shown, MOST_KEPT);
    forget(file.tiny, file.wanted.shown, MOST_KEPT);
    forget(file.large, [file.wanted.looked], 1);
  }

  function findMissing({ wanted: { shown, looked }, small, large, pages }) {
    const asSmall = function (page) { return { page, longest: SMALL, drawn: small }; };
    if (looked && !small.has(looked)) return asSmall(looked);
    if (looked && !large.has(looked)) {
      const { width, height } = pages[looked - 1], sharp = Math.min(LOOK.sharp * 595 / Math.min(width, height), Math.sqrt(MOST_AREA / (width * height)));
      return { page: looked, longest: Math.max(width, height) * sharp, drawn: large };
    }
    const page = shown.find(function (page) { return !small.has(page); });
    return page && asSmall(page);
  }

  function forget(drawn, needed, most) {
    for (const [page, canvas] of drawn) {
      if (drawn.size <= most) return;
      if (needed.includes(page)) continue;
      drawn.delete(page);
      if (canvas) canvas.width = canvas.height = 0; // some browsers keep the memory otherwise
    }
  }

  async function openPictures(file) {
    try {
      file.pictures = await window.PdfPictures.openPictures(file.source, file.password);
      // For a damaged PDF, the two libraries may not find the same pages. A wrong picture is worse than none.
      if (file.pictures.count === file.pages.length) return;
      file.pictures.close();
    } catch (error) { /* the numbers can be added without pictures */ }
    file.pictures = null;
    file.notes.push("noPictures");
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  const pages = startPageField({ field, wrong: find("wrong"), typed: change, left: function () { screen.draw(); } });

  const screen = App.startOneFile("numbers", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "savingDetails", manyFiles: "errorOnePdf" },
    field: { focus: function () { places.find(function (radio) { return radio.checked; }).focus(); } },
    prepare: async function (file) {
      try {
        file.font = await Work.loadFont();
      } catch (error) {
        return "errorNoLibrary";
      }
      file.pages = file.doc.getPages().map(function (page) { return Work.seePage(window.PDFLib, page); });
      file.notes = [...file.notes.map(function (note) { return note === "attachments" ? "keptFiles" : note; }), ...window.PdfDetails.readMarks(file.doc)];
      file.doc = null; // it takes a lot of memory, and only its pages are needed here
      file.small = new Map();
      file.tiny = new Map();
      file.large = new Map();
      await openPictures(file);
      if (document.fonts) await Promise.all(["1", "ص"].map(function (letter) { return document.fonts.load("20px Plex", letter); })).catch(function () {});
    },
    opened: function (file) {
      pages.open(file.pages.length);
      first.value = "1";
      skip.checked = false;
      isStrict = false;
    },
    drop: function (file) {
      file.isDropped = true;
      if (file.pictures) file.pictures.close();
    },
    draw,
    // With mistakes in the fields, the button shows them.
    goes: function (file) { const { numbers, isWrong } = readWish(file); return numbers.size || isWrong ? "now" : "later"; },
    findStop: function () {
      const stop = pages.findStop();
      if (stop || App.readFirst(first.value) !== null) return stop;
      isStrict = true;
      drawFirst();
      sayAgain(firstWrong, firstWrong.textContent);
      return first;
    },
    make: async function (file, onStep) {
      const bytes = await file.source.arrayBuffer().catch(function () { throw window.PdfWork.problem("unreadable"); });
      return { bytes: await Work.addNumbers(bytes, file.password, readWish(file), onStep), name: baseName(file.name, "file") + "-numbered.pdf", pages: file.pages.length };
    },
    ready: function (result) { return say("pdfReady", { pages: say("pages", { n: result.pages }), size: sizeText(result.size) }); },
    failed: function (error) { return { noLibrary: "errorNoLibrary", unreadable: "errorUnreadable" }[error.code] || "errorNumbers"; },
  });

  function change() {
    screen.changed();
    screen.draw();
    screen.saySum();
  }
  first.addEventListener("input", function () {
    if (App.readFirst(first.value) !== null) isStrict = false;
    change();
  });
  first.addEventListener("change", function () {
    isStrict = true;
    screen.draw();
  });
  for (const el of [style, size, skip, ...places]) el.addEventListener("change", change);
})();
