// PDF & Image Toolbox: the Split screen. pdf-work.js takes the pages out, and one-file.js has the file, the
// messages and the buttons, the same as in File details.
//
// 1. Pages      understanding "1-3, 5, 8-10"
// 2. Names      what the finished files are called
// 3. Drawing    showing the strip, and what's wrong with the pages
// 4. Splitting  making the PDFs
// 5. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const say = App.say;

  // ---------------------------------------------------------------------------
  // 1. Pages. A range is { from, to }. One page is a range too: { from: 5, to: 5 }.
  // ---------------------------------------------------------------------------

  // Reads what the user typed, for a PDF with this many pages. Gives the ranges it understood,
  // in the same order, and the first thing that's wrong as [text key, values], or null.
  function readPages(typed, count) {
    const plain = typed
      .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, function (digit) { return digit.charCodeAt(0) & 15; }) // ٣ and ۳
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

  // ---------------------------------------------------------------------------
  // 2. Names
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

  // For tests.js. tests.html has no Split screen, so nothing starts there.
  Object.assign(App, { readPages, withoutRepeats, nameForPages, nameInZip });
  if (!document.getElementById("split-form")) return;

  // ---------------------------------------------------------------------------
  // 3. Drawing
  // ---------------------------------------------------------------------------

  const { planStrip, makeSheets, makeSheetRow, makeSkipped, makeGroup, sizeText, baseName, sayAgain } = App.shared;

  const find = function (name) { return document.getElementById("split-" + name); };
  const strip = find("strip"), sum = find("sum"), said = find("said");
  const field = find("pages"), wrongText = find("wrong"), separate = find("separate");

  let strict = false; // show what's wrong with the typed pages? Not while they're being typed
  let count = 0;      // pages in the open file

  // What the user asked for: { ranges, wrong, pdfs }, where each PDF is a list of ranges.
  function readWish() {
    const { ranges, wrong } = readPages(field.value, count);
    const pdfs = separate.checked
      ? ranges.map(function (range) { return [range]; })
      : ranges.length ? [withoutRepeats(ranges)] : [];
    return { ranges, wrong: wrong || (ranges.length ? null : ["errorEmpty"]), pdfs };
  }

  // Groups in the strip: the first ones, a count, and the last one. More would push the field
  // down on a phone, while the user is typing in it.
  const MOST_GROUPS = 8;

  // Draws what follows from the typed pages: the strip, the sentence under it, and what's wrong.
  function drawWish(file) {
    const { ranges, wrong, pdfs } = readWish();
    const several = pdfs.length > 1;
    if (ranges.length) {
      drawStrip(file, pdfs.flatMap(function (pdf, i) {
        // PDFs have a number and take turns in color, like the files in Merge.
        return pdf.map(function (range) { return { range, number: several && i + 1, soft: several && i % 2 }; });
      }));
      sum.textContent = several ? say("sumZip", { n: pdfs.length }) : say("sumPdf", { n: countPages(pdfs[0]) });
      const repeated = !separate.checked && countPages(pdfs[0]) < countPages(ranges);
      if (repeated) sum.append(" " + say("noteRepeated"));
    } else {
      drawStrip(file, [{ range: { from: 1, to: count }, plain: true }]);
      sum.textContent = say("sumNothing");
    }
    strip.setAttribute("aria-label", say(ranges.length ? "splitStrip" : "splitStripAll"));

    const text = strict && wrong ? say(wrong[0], wordPages(wrong[1])) : "";
    if (wrongText.textContent !== text) wrongText.textContent = text;
    field.setAttribute("aria-invalid", String(Boolean(text)));
  }
  // "This PDF has {pages}" needs the word too: "24 pages".
  function wordPages(values) {
    return values && values.pages ? { ...values, pages: say("pages", { n: values.pages }) } : values;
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
        return makeGroup(sheets, "", say("moreRanges", { n: skipped.length }));
      }
      const { range, number, soft, plain } = group;
      const sheets = makeSheets(file.pages.slice(range.from - 1, range.to), plans[i]);
      const caption = say("pageRange", { n: countPages([range]), from: range.from, to: range.to });
      return makeGroup(sheets, soft ? "soft" : plain ? "plain" : "", caption, number);
    }));
  }

  // ---------------------------------------------------------------------------
  // 4. Splitting
  // ---------------------------------------------------------------------------

  async function split(file, onStep) {
    const { pdfs } = readWish();
    const base = baseName(file.name, "split");
    const made = [];
    for (let i = 0; i < pdfs.length; i++) {
      await onStep("splittingPdf", { n: i + 1, total: pdfs.length });
      made.push(await window.PdfWork.takePages(file.doc, listPages(pdfs[i])));
    }
    const facts = { pdfs: made.length, pages: countPages(pdfs.flat()) };
    if (made.length === 1) return { bytes: made[0], name: nameForPages(base, pdfs[0]), ...facts };
    const zip = await window.PdfWork.makeZip(made.map(function (bytes, i) {
      return [nameInZip(base, pdfs[i], i, made.length), bytes];
    }));
    return { bytes: zip, name: base + "-split.zip", ...facts };
  }

  // ---------------------------------------------------------------------------
  // 5. Start
  // ---------------------------------------------------------------------------

  const screen = App.startOneFile("split", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "splitting", manyFiles: "errorOneFile" },
    field,
    typeFirst: true,
    opened: function (file) {
      field.value = "";
      strict = false;
      count = file.pages.length;
    },
    draw: drawWish,
    findStop: function (file) {
      strict = true;
      if (!readWish().wrong) return null;
      drawWish(file);
      sayAgain(wrongText, wrongText.textContent);
      return field;
    },
    make: split,
    ready: function (result) {
      const size = sizeText(result.size);
      return result.pdfs > 1
        ? say("zipReady", { pdfs: say("pdfs", { n: result.pdfs }), size: size })
        : say("pdfReady", { pages: say("pages", { n: result.pages }), size: size });
    },
    failed: function (error) { return error.code === "noLibrary" ? "errorNoZip" : "errorSplit"; },
  });

  // Screen readers hear the new sum once the typing stops, not after every key.
  let saying = 0;
  function sayLater() {
    clearTimeout(saying);
    saying = setTimeout(function () { if (!screen.isBusy()) said.textContent = sum.textContent; }, 1000);
  }
  field.addEventListener("input", function () {
    screen.changed();
    if (!readWish().wrong) strict = false;
    screen.draw();
    sayLater();
  });
  // When the user leaves the field, it's time to say what's wrong. An empty one is fine.
  field.addEventListener("change", function () {
    if (field.value.trim()) strict = true;
    screen.draw();
  });
  separate.addEventListener("change", function () {
    screen.changed();
    screen.draw();
    sayLater();
  });
})();
