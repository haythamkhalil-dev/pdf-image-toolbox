// PDF & Image Toolbox: putting numbers on the pages of a PDF. No interface code here.
//
// 1. Text   what a number says, in English and Arabic
// 2. Place  where it goes on a page
// 3. Font   the shapes of the letters, inside the PDF
// 4. Page   writing the number, whatever the page did before
// 5. PDF    doing all of it
//
// The numbers are real text, so they are sharp in print, can be searched, and take almost no space. The fonts that every PDF
// program has know no Arabic, so the PDF gets a tiny font with just the letters that are needed.

(function () {
  "use strict";

  const { load, openPdf, pause, tools } = window.PdfWork;

  // ---------------------------------------------------------------------------
  // 1. Text
  // ---------------------------------------------------------------------------

  // {n} is the number of the page, and {total} the last number. "digits" are the ones to write them with.
  const STYLES = {
    number: { text: "{n}" },
    total: { text: "{n} / {total}" },
    english: { text: "Page {n} of {total}" },
    arabic: { text: "صفحة {n} من {total}", isArabic: true },
    eastern: { text: "{n}", digits: "٠١٢٣٤٥٦٧٨٩" },
    easternArabic: { text: "صفحة {n} من {total}", isArabic: true, digits: "٠١٢٣٤٥٦٧٨٩" },
  };

  // Gives a number the way a style writes it: tellNumber("english", 3, 12) gives "Page 3 of 12".
  function tellNumber(style, n, total) {
    const { text } = STYLES[style];
    return text.replace("{n}", writeDigits(style, n)).replace("{total}", writeDigits(style, total));
  }
  function writeDigits(style, number) {
    const { digits } = STYLES[style];
    return digits ? String(number).replace(/\d/g, function (digit) { return digits[digit]; }) : String(number);
  }

  // The shapes for a text, from left to right, as [number in the font, width]. In Arabic, the words go from right to left,
  // but the digits of a number don't.
  function findShapes(font, style, text) {
    const words = text.split(/( )/);
    if (STYLES[style].isArabic) words.reverse();
    return words.flatMap(function (word) {
      return font.words[word] || Array.from(word, function (letter) { return font.letters[letter]; });
    });
  }
  // As a part of the text size.
  function measure(shapes) { return shapes.reduce(function (sum, shape) { return sum + shape[1]; }, 0) / 1000; }

  // ---------------------------------------------------------------------------
  // 2. Place. Sizes are in points, 72 to an inch, and x and y count from the bottom left of the page, the way it's seen.
  // ---------------------------------------------------------------------------

  const A4 = 595;      // the short side
  const MARGIN = 30;   // to the edge of the paper, on A4. Printers can't print closer than half of that
  const LEAST = 7;     // the smallest text
  const TALL = 0.71;   // the height of a digit, as a part of the text size
  const HALO = 0.22;   // the white edge around the letters, both sides together, as a part of the text size

  // Gives { x, y, size, width, height } for a text on a page of this size. "place" is such as "bottom-center", "points" the text
  // size on A4, and "part" the width that measure() gives. On larger and smaller pages, everything grows and shrinks with
  // the page: phone apps often make pages more than a meter wide.
  function findSpot(page, place, points, part) {
    const unit = Math.min(page.width, page.height) / A4;
    const margin = MARGIN * unit;
    const size = Math.min(Math.max(points * unit, LEAST), Math.max(1, page.width - 2 * margin) / part);
    const width = part * size, height = TALL * size;
    const [end, side] = place.split("-");
    return {
      x: side === "left" ? margin : side === "right" ? page.width - margin - width : (page.width - width) / 2,
      y: end === "top" ? page.height - margin - height : margin,
      size, width, height,
    };
  }

  // Is there already something where the number goes? The canvas has a picture of the page. A plain background doesn't count,
  // whatever its color, and neither does the light noise of a scan.
  function isTaken(canvas, page, { x, y, width, height, size }) {
    if (window.CompressWork.isBlocked()) return false; // the browser spoils pictures, so they say nothing
    const scale = canvas.width / page.width, edge = size * HALO;
    const left = Math.max(0, Math.floor((x - edge) * scale)), top = Math.max(0, Math.floor((page.height - y - height - edge) * scale));
    const wide = Math.min(canvas.width - left, Math.ceil((width + 2 * edge) * scale)), tall = Math.min(canvas.height - top, Math.ceil((height + 2 * edge) * scale));
    if (wide < 1 || tall < 1) return false;
    const { data } = canvas.getContext("2d").getImageData(left, top, wide, tall);
    const lights = Array.from({ length: wide * tall }, function (_, i) { return data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11; });
    const usual = lights.slice().sort(function (a, b) { return a - b; })[lights.length >> 1];
    const others = lights.filter(function (light) { return Math.abs(light - usual) > 60; }).length;
    return others > Math.max(2, lights.length * 0.02);
  }

  // How a page is seen: { width, height, matrix }. The matrix leads from there to where the PDF counts from.
  function seePage(Lib, page) {
    const [crop, media] = [page.getCropBox(), page.getMediaBox()].map(function ({ x, y, width, height }) {
      return [Math.min(x, x + width), Math.min(y, y + height), Math.max(x, x + width), Math.max(y, y + height)];
    });
    let [left, low, right, high] = [Math.max(crop[0], media[0]), Math.max(crop[1], media[1]), Math.min(crop[2], media[2]), Math.min(crop[3], media[3])];
    if (left >= right || low >= high) [left, low, right, high] = media;
    const wide = right - left, tall = high - low;
    const { angle } = page.getRotation();
    const turn = angle % 90 ? 0 : ((angle % 360) + 360) % 360; // another angle is a mistake, and programs show such a page upright
    const matrix = { 0: [1, 0, 0, 1, left, low], 90: [0, 1, -1, 0, right, low], 180: [-1, 0, 0, -1, right, high], 270: [0, -1, 1, 0, left, high] }[turn];
    return { width: turn % 180 ? tall : wide, height: turn % 180 ? wide : tall, matrix };
  }

  // ---------------------------------------------------------------------------
  // 3. Font
  // ---------------------------------------------------------------------------

  function loadFont() { return load("lib/page-numbers-font.js", "PageNumbersFont"); }

  // Puts the font into the PDF, and gives [font, halo]. The white edge around each number (see writeNumber) is the same text once
  // more. In its font, all letters count as spaces, so that the number is only once in the text of the page.
  function addFont(Lib, doc, font) {
    const { context } = doc, name = "NUMBER+PageNumbers";
    const all = [...Object.entries(font.letters).map(function ([letter, shape]) { return [...shape, letter]; }), ...Object.values(font.words).flat()];
    const widths = [];
    for (const [number, width] of all) widths[number] = width;
    widths[0] = 500;

    const bytes = Uint8Array.from(atob(font.file), function (letter) { return letter.charCodeAt(0); });
    const inner = context.register(context.obj({
      Type: "Font", Subtype: "CIDFontType2", BaseFont: name, CIDToGIDMap: "Identity", DW: 500, W: [0, widths],
      CIDSystemInfo: { Registry: Lib.PDFString.of("Adobe"), Ordering: Lib.PDFString.of("Identity"), Supplement: 0 },
      FontDescriptor: context.register(context.obj({
        Type: "FontDescriptor", FontName: name, Flags: 4, FontBBox: font.box, ItalicAngle: 0, Ascent: 780, Descent: -240, CapHeight: 698, StemV: 80,
        FontFile2: context.register(context.flateStream(bytes, { Length1: bytes.length })),
      })),
    }));
    return [false, true].map(function (isHalo) {
      const lines = all.map(function ([number, , letter]) { return "<" + hex(number) + "> <" + hex(isHalo ? 32 : letter.charCodeAt(0)) + ">"; });
      const map = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Numbers def /CMapType 2 def\n" +
        "1 begincodespacerange <0000> <ffff> endcodespacerange\n" + lines.length + " beginbfchar\n" + lines.join("\n") +
        "\nendbfchar endcmap CMapName currentdict /CMap defineresource pop end end";
      return context.register(context.obj({
        Type: "Font", Subtype: "Type0", BaseFont: name, Encoding: "Identity-H", DescendantFonts: [inner], ToUnicode: context.register(context.flateStream(map)),
      }));
    });
  }
  function hex(number) { return number.toString(16).padStart(4, "0"); }

  // Puts things that the steps of a page use on the lists of this page, and gives the names they have there: "kind" is such as "Font", and
  // "base" how the names begin. Pages often share one list.
  function listThings(Lib, page, kind, base, things) {
    const { PDFName, PDFDict } = Lib;
    const { context } = page.doc;
    const find = function (holder, key, value) {
      if (value instanceof PDFDict) return value;
      const made = context.obj({});
      holder.set(PDFName.of(key), made);
      return made;
    };
    const resources = find(page.node, "Resources", context.lookup(page.node.getInheritableAttribute(PDFName.of("Resources"))));
    const list = find(resources, kind, resources.lookup(PDFName.of(kind)));
    return things.map(function (thing, i) {
      // The name could be taken, because this PDF went through this tool before.
      let name = PDFName.of(base + i);
      for (let n = 2; list.has(name) && list.get(name) !== thing; n++) name = PDFName.of(base + i + "-" + n);
      list.set(name, thing);
      return name;
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Page
  // ---------------------------------------------------------------------------

  // Writes a text on a page, on top of everything else: { shapes, spot, matrix }. A thin white edge around the letters
  // keeps them readable on dark pages, and can't be seen on white ones.
  function writeNumber(Lib, page, fonts, frame, { shapes, spot, matrix }) {
    const { context } = page.doc;
    const [name, halo] = listThings(Lib, page, "Font", "PageNumbers", fonts);
    const short = function (number) { return String(Number(number.toFixed(3))); };
    const code = "<" + shapes.map(function (shape) { return hex(shape[0]); }).join("") + "> Tj";
    const size = short(spot.size), at = "1 0 0 1 " + short(spot.x) + " " + short(spot.y) + " Tm ";
    // An "artifact" isn't part of the text for screen readers, which know the page number themselves.
    const steps = [
      "/Artifact <</Type /Pagination /Subtype /" + (spot.y * 2 > spot.pageHeight ? "Header" : "Footer") + ">> BDC q",
      matrix.map(short).join(" ") + " cm BT",
      halo + " " + size + " Tf 1 Tr 1 G 1 j " + short(spot.size * HALO) + " w " + at + code,
      name + " " + size + " Tf 0 Tr 0 g " + at + code,
      "ET Q EMC",
    ].join("\n");

    const { before, after, contents } = closeSteps(Lib, page, frame);
    const end = context.register(context.flateStream(after + steps));
    page.node.set(Lib.PDFName.of("Contents"), context.obj([before, ...contents, end]));
  }

  // What a page does at its beginning can change how everything after it looks: its size, its place, its color. "q" remembers
  // how it was before, and "Q" goes back to that. Gives { before, contents, after }: the parts of the page between them.
  // "frame" keeps the "q" that all pages share.
  function closeSteps(Lib, page, frame) {
    const { PDFName, PDFArray, PDFRawStream } = Lib;
    const { context } = page.doc;
    const value = page.node.get(PDFName.of("Contents")), found = context.lookup(value);
    let contents = found instanceof PDFArray ? found.asArray() : value && found ? [value] : [];
    let open = 0, marks = 0, isWriting = false;
    const extra = [];
    try {
      const streams = contents.map(function (part) { return context.lookup(part); }).filter(function (part) { return part instanceof PDFRawStream; });
      const bytes = tools.joinStreams(Lib, streams);
      tools.readSteps(bytes, function (step, values, at) {
        if (step === "q") open++;
        else if (step === "Q" && open) open--;
        else if (step === "Q" || step === ")") extra.push(at);
        else if (step === "BT" || step === "ET") isWriting = step === "BT";
        else if (step === "BDC" || step === "BMC") marks++;
        else if (step === "EMC" && marks) marks--;
      });
      // Programs ignore a "Q" that nothing belongs to. After the new "q" it would mean something, so it goes. So does a bracket
      // that nothing belongs to, or some programs wouldn't draw the number.
      if (extra.length) {
        for (const at of extra) bytes[at] = 32;
        contents = [context.register(context.flateStream(bytes))];
      }
    } catch (error) { /* it can't be read, so nobody can say what it leaves open */ }
    frame.start = frame.start || context.register(context.stream("q\n"));
    return { before: frame.start, contents, after: "\n" + (isWriting ? "ET " : "") + "EMC ".repeat(marks) + "Q ".repeat(open + 1) + "\n" };
  }

  // ---------------------------------------------------------------------------
  // 5. PDF
  // ---------------------------------------------------------------------------

  // Which number each page gets, as a map from the page. "pages" are the ones that get a number, and "first" is the number of the
  // first of them. Pages between them that get none are counted too, because the reader counts them.
  function countOn(pages, first) {
    const sorted = Array.from(new Set(pages)).sort(function (a, b) { return a - b; });
    return new Map(sorted.map(function (page) { return [page, first + page - sorted[0]]; }));
  }

  // Gives a new PDF with page numbers. wish = { pages, first, style, place, points }: see countOn(), STYLES and findSpot().
  // It opens the bytes itself. onStep() is called now and then. Fails with the codes of openPdf(), and with "damaged" when the
  // new PDF can't be opened again.
  async function addNumbers(bytes, password, wish, onStep) {
    let { doc } = await openPdf(bytes, password);
    bytes = null; // makes room
    const Lib = window.PDFLib, font = await loadFont();
    window.CompressWork.clean(Lib, doc);
    await onStep();

    const numbers = countOn(wish.pages, wish.first), total = Array.from(numbers.values()).pop();
    const fonts = addFont(Lib, doc, font), frame = {};
    const pages = doc.getPages(), count = pages.length;
    for (const [place, n] of numbers) {
      const page = pages[place - 1], { matrix, ...shape } = seePage(Lib, page);
      const shapes = findShapes(font, wish.style, tellNumber(wish.style, n, total));
      const spot = { ...findSpot(shape, wish.place, wish.points, measure(shapes)), pageHeight: shape.height };
      writeNumber(Lib, page, fonts, frame, { shapes, spot, matrix });
      await onStep();
    }
    const made = new Blob([await doc.save({ useObjectStreams: true, updateFieldAppearances: false, addDefaultPage: false, objectsPerTick: 1500 })], { type: "application/pdf" });
    doc = null;
    await pause();
    await window.CompressWork.checkPdf(made, count);
    return made;
  }

  window.NumbersWork = { STYLES, tellNumber, findShapes, measure, findSpot, isTaken, seePage, countOn, loadFont, addNumbers, HALO, closeSteps, listThings }; // the last two for watermark-work.js
})();
