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

  // For tests.js. tests.html has no such screen, so nothing starts there.
  if (!document.getElementById("numbers-form")) return;

  const say = App.say, Work = window.NumbersWork;
  const {
    make, makeSmall, pickPages, makePages, makeGroup, makePictureSheet, openPictures, drawPictures, forget, drawFile, sizeText, baseName, withoutRepeats, listPages, startPageField, sayAgain,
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
    const shown = pickPages(file.pages.length, from, to, MOST_SHEETS);

    // A page that already has something in this place is the one to look at.
    const taken = shown.find(function (page) { return numbers.has(page) && isTaken(file, page, wish); });
    const looked = taken || (numbers.size ? from : null);
    strip.replaceChildren(...looked ? [makePiece(file, looked, wish)] : [], ...makeNumbered(file, shown, wish));

    sum.textContent = numbers.size ? say("sumNumbers", { n: numbers.size, from: numbers.get(from), to: wish.total }) : wish.isWrong ? "" : say("sumNoNumbers");
    if (taken) sum.append(" " + say("numberTaken", { page: taken }));
    skipLine.hidden = file.pages.length < 2; // the only page isn't a cover
    pages.draw();
    drawFirst();
    drawFile(file);
    drawMissing(file, shown, looked);
  }

  // The small pictures. A mark is where the number goes, and the caption is the number itself.
  function makeNumbered(file, shown, wish) {
    const digits = wish.style.startsWith("eastern") ? "eastern" : "number";
    return makePages(shown, function (page) {
      const sheets = makePictureSheet(file.pages[page - 1], file.tiny.get(page) || "");
      const number = wish.numbers.get(page), group = makeGroup(sheets, "", number === undefined ? "\u2013" : "");
      if (number !== undefined) {
        group.querySelector(".caption").append(make("b", "", Work.tellNumber(digits, number)));
        sheets.firstChild.append(makeMark(file.pages[page - 1], findSpot(file, page, wish)));
      }
      return group;
    });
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

  // Draws the pictures that are missing: first the page of the piece, and then the others. "shown" are the pages in the strip.
  async function drawMissing(file, shown, looked) {
    const { small, large, tiny } = file;
    const wanted = [...looked ? [looked] : [], ...shown].map(function (page) { return { page, longest: SMALL, drawn: small }; });
    if (looked) {
      const { width, height } = file.pages[looked - 1], sharp = Math.min(LOOK.sharp * 595 / Math.min(width, height), Math.sqrt(MOST_AREA / (width * height)));
      wanted.splice(1, 0, { page: looked, longest: Math.max(width, height) * sharp, drawn: large });
    }
    const hasDrawn = await drawPictures(file, wanted, async function (page, canvas, drawn) {
      if (canvas && drawn === small) tiny.set(page, await makeSmall(canvas));
      if (!file.isDropped) screen.draw();
    });
    if (!hasDrawn) return;
    const needed = function (drawn) { return file.wanted.filter(function (one) { return one.drawn === drawn; }).map(function (one) { return one.page; }); };
    forget(small, needed(small), MOST_KEPT);
    forget(tiny, needed(small), MOST_KEPT);
    forget(large, needed(large), 1);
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
