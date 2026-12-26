// PDF & Image Toolbox: the Split screen. pdf-work.js takes the pages out, and one-file.js has the file, the
// messages and the buttons, the same as in File details.
//
// 1. Names      what the finished files are called
// 2. Drawing    showing the strip
// 3. Splitting  making the PDFs
// 4. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;
  const { withoutRepeats, countPages, listPages } = App.shared;

  // ---------------------------------------------------------------------------
  // 1. Names
  // ---------------------------------------------------------------------------

  // "contract-pages-1-3_5.pdf"
  function nameForPages(base, ranges) {
    const pages = ranges.map(function ({ from, to }) { return from === to ? from : from + "-" + to; }).join("_");
    if (pages.length > 40) return base + "-pages.pdf";
    return base + (countPages(ranges) === 1 ? "-page-" : "-pages-") + pages + ".pdf";
  }

  // In the ZIP, the number each PDF has on the screen comes first: "02-contract-page-5.pdf".
  // It keeps them in order, and apart when two have the same pages.
  function nameInZip(base, ranges, i, total) {
    return String(i + 1).padStart(String(total).length, "0") + "-" + nameForPages(base, ranges);
  }

  // When every page becomes a PDF, the page is enough: "contract-page-05.pdf". The same number of digits for all, or a ZIP would
  // show page 10 before page 2.
  function nameForPage(base, page, last) { return base + "-page-" + String(page).padStart(String(last).length, "0") + ".pdf"; }

  // For tests.js. tests.html has no Split screen, so nothing starts there.
  Object.assign(App, { nameForPages, nameInZip });
  if (!document.getElementById("split-form")) return;

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  const { planStrip, makeSheets, makeSheetRow, makeSkipped, makeGroup, sizeText, baseName, tellPages, startPageField } = App.shared;

  const find = function (name) { return document.getElementById("split-" + name); };
  const strip = find("strip"), sum = find("sum"), field = find("pages"), hint = find("hint"), into = find("into");

  // "one" PDF, or one for each of the "ranges" or "pages".
  function readInto() { return into.querySelector("input:checked").value; }

  // What the user asked for: { ranges, pdfs }, where each PDF is a list of ranges. For a PDF of every page, nothing typed means all
  // pages.
  function readWish(file) {
    const { ranges: typed, wrong } = pages.read(), kind = readInto();
    const ranges = kind === "pages" && !typed.length && !wrong ? [{ from: 1, to: file.pages.length }] : typed;
    if (kind === "ranges") return { ranges, pdfs: ranges.map(function (range) { return [range]; }) };
    const once = withoutRepeats(ranges);
    if (kind === "pages") return { ranges, pdfs: listPages(once).map(function (page) { return [{ from: page, to: page }]; }) };
    return { ranges, pdfs: ranges.length ? [once] : [] };
  }

  // Groups in the strip: the first ones, a count, and the last one. More would push the field
  // down on a phone, while the user is typing in it.
  const MOST_GROUPS = 8;

  // Draws what follows from the typed pages: the strip, the sentence under it, and what's wrong.
  function drawWish(file) {
    const { ranges, pdfs } = readWish(file), kind = readInto();
    const several = pdfs.length > 1;
    if (ranges.length) {
      drawStrip(file, pdfs.flatMap(function (pdf, i) {
        // PDFs have a number and take turns in color, like the files in Merge.
        return pdf.map(function (range) { return { range, number: several && kind === "ranges" && i + 1, soft: several && i % 2 }; });
      }));
      sum.textContent = several ? say("sumZip", { n: pdfs.length }) : say("sumPdf", { n: countPages(pdfs[0]) });
      const repeated = kind !== "ranges" && countPages(pdfs.flat()) < countPages(ranges);
      if (repeated) sum.append(" " + say("noteRepeated"));
    } else {
      drawStrip(file, [{ range: { from: 1, to: file.pages.length }, plain: true }]);
      sum.textContent = say("sumNothing");
    }
    strip.setAttribute("aria-label", say(ranges.length ? "splitStrip" : "splitStripAll"));
    hint.textContent = say(kind === "pages" ? "splitHintAll" : "splitHint");
    pages.draw();
  }

  // Each group is { range, number, soft, plain }.
  function drawStrip(file, groups) {
    const extra = groups.length - MOST_GROUPS + 1;
    const shown = extra > 1 ? [...groups.slice(0, MOST_GROUPS - 2), null, groups[groups.length - 1]] : groups;
    const plans = planStrip(shown.map(function (group) { return group ? countPages([group.range]) : 1; }));

    strip.replaceChildren(...shown.map(function (group, i) {
      if (!group) {
        const skipped = groups.slice(MOST_GROUPS - 2, -1).map(function (other) { return other.range; });
        const sheets = makeSheetRow();
        sheets.append(makeSkipped(countPages(skipped)));
        return makeGroup(sheets, "", readInto() === "pages" ? tellPages(listPages(skipped)) : say("moreRanges", { n: skipped.length }));
      }
      const { range, number, soft, plain } = group;
      const sheets = makeSheets(file.pages.slice(range.from - 1, range.to), plans[i]);
      const caption = say("pageRange", { n: countPages([range]), from: range.from, to: range.to });
      return makeGroup(sheets, soft ? "soft" : plain ? "plain" : "", caption, number);
    }));
  }

  // ---------------------------------------------------------------------------
  // 3. Splitting
  // ---------------------------------------------------------------------------

  async function split(file, onStep) {
    const { pdfs } = readWish(file), kind = readInto();
    const base = baseName(file.name, "split");
    const made = [];
    for (let i = 0; i < pdfs.length; i++) {
      await onStep("splittingPdf", { n: i + 1, total: pdfs.length });
      made.push(new Blob([await window.PdfWork.takePages(file.doc, listPages(pdfs[i]))])); // the browser can move this out of memory
    }
    const facts = { pdfs: made.length, pages: countPages(pdfs.flat()) };
    if (made.length === 1) return { bytes: made[0], name: nameForPages(base, pdfs[0]), ...facts };
    const zip = await window.PdfWork.makeZip(made.map(function (bytes, i) {
      return [kind === "pages" ? nameForPage(base, pdfs[i][0].from, file.pages.length) : nameInZip(base, pdfs[i], i, made.length), bytes];
    }));
    return { bytes: zip, name: base + "-split.zip", ...facts };
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  const pages = startPageField({
    field, wrong: find("wrong"), mustType: function () { return readInto() !== "pages"; }, typed: change, left: function () { screen.draw(); },
  });

  const screen = App.startOneFile("split", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "splitting", manyFiles: "errorOneFile", stopped: "stoppedPdf" },
    field,
    typeFirst: true,
    canStop: true,
    opened: function (file) { pages.open(file.pages.length); },
    draw: drawWish,
    findStop: function () { return pages.findStop(); },
    make: split,
    ready: function (result) {
      const size = sizeText(result.size);
      return result.pdfs > 1
        ? say("zipReady", { pdfs: say("pdfs", { n: result.pdfs }), size: size })
        : say("pdfReady", { pages: say("pages", { n: result.pages }), size: size });
    },
    failed: function (error) { return error.code === "noLibrary" ? "errorNoZip" : "errorSplit"; },
  });

  function change() {
    screen.changed();
    screen.draw();
    screen.saySum();
  }
  into.addEventListener("change", change);
})();
