// PDF Toolbox: the Split screen. pdf-work.js takes the pages out, and shared.js has what this
// screen has in common with the others.
//
// 1. Pages      understanding "1-3, 5, 8-10"
// 2. Names      what the finished files are called
// 3. File       choosing and unlocking it
// 4. Drawing    showing the strip, the file and the messages
// 5. Splitting  making the PDFs and downloading them
// 6. Start

(function () {
  "use strict";

  const App = window.PdfToolbox;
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

  // "contract.pdf" gives "contract", without characters that a file name can't have everywhere.
  function baseName(name) {
    const base = name.replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim();
    return Array.from(base).slice(0, 80).join("") || "split";
  }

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
  Object.assign(App, { readPages, withoutRepeats, nameForPages, nameInZip, baseName });
  if (!document.getElementById("split-form")) return;

  // ---------------------------------------------------------------------------
  // 3. File
  // ---------------------------------------------------------------------------

  const {
    make, planStrip, makeSheets, makeSheetRow, makeSkipped, makeUnknownSheet, newFile, openFile, tryPassword,
    drawFile, sizeText, sayAgain, drawErrors, makeResult, drawResult, takeDrops,
  } = App.shared;

  const section = document.querySelector('[data-tool="split"]');
  const find = function (name) { return document.getElementById("split-" + name); };
  const empty = find("empty"), strip = find("strip"), sum = find("sum"), panel = find("file"), about = find("about");
  const form = find("form"), field = find("pages"), wrongText = find("wrong"), separate = find("separate");
  const problems = find("problems"), status = find("status"), said = find("said");
  const goButton = find("go"), addButton = find("add"), input = find("input");

  let file = null;     // as newFile() in shared.js makes it
  let errors = [];     // [text key, values], shown until the next change
  let strict = false;  // show what's wrong with the typed pages? Not while they're being typed
  let busy = false;    // while splitting
  let result = null;   // { url, name, size, pages, pdfs } of the last split
  let progress = null; // [text key, values]

  async function takeFile(chosen) {
    if (!chosen.length || busy) return;
    changed();
    if (chosen.length > 1) errors.push(["errorOneFile"]);
    // If the new file can't be opened, the one before it stays.
    const before = file && file.state === "opening" ? file.before : file;
    const next = newFile(chosen[0], function () { if (!busy) unlock(next); });
    next.before = before;
    file = next;
    draw();

    const code = await openFile(next, chosen[0]);
    if (file !== next) return; // another one was chosen meanwhile
    next.before = null;
    if (code && code !== "locked") {
      file = before;
      errors.push([code, { name: next.name }]);
      draw();
    } else if (code) {
      draw();
    } else {
      opened();
      // On a laptop the user can type right away. On a phone the keyboard would hide the strip.
      const waiting = [document.body, addButton].includes(document.activeElement);
      if (waiting && !section.hidden && matchMedia("(hover: hover)").matches) field.focus();
    }
  }

  async function unlock(locked) {
    const code = await tryPassword(locked);
    if (code === "locked" || file !== locked) return;
    if (code) {
      file = null;
      errors.push([code, { name: locked.name }]);
      draw();
      addButton.focus();
      return;
    }
    errors = [];
    opened();
    field.focus();
  }

  function opened() {
    field.value = "";
    strict = false;
    draw();
    said.textContent = say("fileOpened", { name: file.name, pages: say("pages", { n: file.pages.length }) });
  }

  // Any change makes the last result and the old errors out of date.
  function changed() {
    errors = [];
    if (result) URL.revokeObjectURL(result.url);
    result = null;
  }

  // What the user asked for: { ranges, wrong, pdfs }, where each PDF is a list of ranges.
  function readWish() {
    const { ranges, wrong } = readPages(field.value, file.pages.length);
    const pdfs = separate.checked
      ? ranges.map(function (range) { return [range]; })
      : ranges.length ? [withoutRepeats(ranges)] : [];
    return { ranges, wrong: wrong || (ranges.length ? null : ["errorEmpty"]), pdfs };
  }

  // ---------------------------------------------------------------------------
  // 4. Drawing
  // ---------------------------------------------------------------------------

  // Groups in the strip: the first ones, a count, and the last one. More would push the field
  // down on a phone, while the user is typing in it.
  const MOST_GROUPS = 8;

  function draw() {
    const ready = Boolean(file) && file.state === "ready";
    empty.hidden = Boolean(file);
    strip.hidden = panel.hidden = !file;
    sum.hidden = form.hidden = goButton.hidden = !ready;
    addButton.classList.toggle("main", !file);
    addButton.textContent = say(file ? "chooseOther" : "choosePdf");
    if (file) {
      if (about.firstChild !== file.about.text) {
        about.replaceChildren(file.about.text, file.about.lock, file.about.notes);
      }
      drawFile(file);
    }
    if (ready) drawWish();
    else if (file) drawStrip([{ caption: file.state === "locked" ? say("stripLocked") : "" }]);
    drawErrors(problems, errors);
    drawStatus();
  }

  // Draws what follows from the typed pages: the strip, the sentence under it, and what's wrong.
  function drawWish() {
    const { ranges, wrong, pdfs } = readWish();
    const several = pdfs.length > 1;
    if (ranges.length) {
      drawStrip(pdfs.flatMap(function (pdf, i) {
        // PDFs have a number and take turns in color, like the files in Merge.
        return pdf.map(function (range) { return { range, number: several && i + 1, soft: several && i % 2 }; });
      }));
      sum.textContent = several ? say("sumZip", { n: pdfs.length }) : say("sumPdf", { n: countPages(pdfs[0]) });
      const repeated = !separate.checked && countPages(pdfs[0]) < countPages(ranges);
      if (repeated) sum.append(" " + say("noteRepeated"));
    } else {
      drawStrip([{ range: { from: 1, to: file.pages.length }, plain: true }]);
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

  // Each group is { range, number, soft, plain, caption }. Without a range it's a closed file.
  function drawStrip(groups) {
    const extra = groups.length - MOST_GROUPS + 1;
    const shown = extra > 1 ? [...groups.slice(0, MOST_GROUPS - 2), null, groups[groups.length - 1]] : groups;
    const plans = planStrip(shown.map(function (group) { return group && group.range ? countPages([group.range]) : 1; }));

    strip.replaceChildren(...shown.map(function (group, i) {
      if (!group) {
        const skipped = groups.slice(MOST_GROUPS - 2, -1).map(function (other) { return other.range; });
        const sheets = makeSheetRow();
        sheets.append(makeSkipped(countPages(skipped)));
        return makeGroup(sheets, "", say("moreRanges", { n: skipped.length }));
      }
      const { range, number, soft, plain } = group;
      if (!range) return makeGroup(makeUnknownSheet(), "", group.caption);
      const sheets = makeSheets(file.pages.slice(range.from - 1, range.to), plans[i]);
      const caption = say("pageRange", { n: countPages([range]), from: range.from, to: range.to });
      return makeGroup(sheets, soft ? "soft" : plain ? "plain" : "", caption, number);
    }));
  }

  function makeGroup(sheets, kind, text, number) {
    const caption = make("span", "caption", text);
    if (number) caption.prepend(make("b", "", String(number)), " ");
    const group = make("li", "group " + kind, sheets);
    group.append(caption);
    return group;
  }

  function drawStatus() {
    panel.inert = addButton.disabled = busy;
    goButton.setAttribute("aria-disabled", String(busy));
    if (busy) {
      status.textContent = say(progress[0], progress[1]);
    } else if (result) {
      const size = sizeText(result.size);
      const text = result.pdfs > 1
        ? say("zipReady", { pdfs: say("pdfs", { n: result.pdfs }), size: size })
        : say("pdfReady", { pages: say("pages", { n: result.pages }), size: size });
      drawResult(status, text, result);
    } else {
      status.textContent = "";
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Splitting
  // ---------------------------------------------------------------------------

  async function split() {
    if (busy || !file || file.state !== "ready") return;
    const { wrong, pdfs } = readWish();
    strict = true;
    if (wrong) {
      drawWish();
      sayAgain(wrongText, wrongText.textContent);
      field.focus();
      return;
    }

    changed();
    // The field is switched off for now, and the keyboard focus would get lost with it.
    if (panel.contains(document.activeElement)) goButton.focus();
    busy = true;
    progress = ["splitting"];
    draw();
    const started = Date.now();
    let paused = 0;
    try {
      const base = baseName(file.name);
      const made = [];
      for (let i = 0; i < pdfs.length; i++) {
        // Let the browser show how far it is. Only long work needs to count.
        if (Date.now() - paused > 100) {
          if (Date.now() - started > 1000) {
            progress = ["splittingPdf", { n: i + 1, total: pdfs.length }];
            drawStatus();
          }
          await new Promise(function (done) { setTimeout(done, 20); });
          paused = Date.now();
        }
        made.push(await window.PdfWork.takePages(file.doc, listPages(pdfs[i])));
      }
      if (made.length > 1) {
        const zip = await window.PdfWork.makeZip(made.map(function (bytes, i) {
          return [nameInZip(base, pdfs[i], i, made.length), bytes];
        }));
        result = makeResult(zip, base + "-split.zip");
      } else {
        result = makeResult(made[0], nameForPages(base, pdfs[0]));
      }
      Object.assign(result, { pdfs: made.length, pages: countPages(pdfs.flat()) });
    } catch (error) {
      errors.push([error.code === "noLibrary" ? "errorNoZip" : "errorSplit"]);
    }
    busy = false;
    draw();
    if (result) status.querySelector("a").click();
  }

  // ---------------------------------------------------------------------------
  // 6. Start
  // ---------------------------------------------------------------------------

  function chooseFile() {
    // The library can load while the user is choosing. If it fails, takeFile() reports it.
    window.PdfWork.loadLibrary().catch(function () {});
    input.click();
  }

  addButton.addEventListener("click", chooseFile);
  empty.addEventListener("click", chooseFile);
  input.addEventListener("change", function () {
    takeFile(Array.from(input.files));
    input.value = ""; // so the same file can be chosen again
  });

  // Screen readers hear the new sum once the typing stops, not after every key.
  let saying = 0;
  function sayLater() {
    clearTimeout(saying);
    saying = setTimeout(function () { if (!busy && !result) said.textContent = sum.textContent; }, 1000);
  }
  field.addEventListener("input", function () {
    changed();
    if (!readWish().wrong) strict = false;
    draw();
    sayLater();
  });
  // When the user leaves the field, it's time to say what's wrong. An empty one is fine.
  field.addEventListener("change", function () {
    if (field.value.trim()) strict = true;
    draw();
  });
  separate.addEventListener("change", function () {
    changed();
    draw();
    sayLater();
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault();
    split();
  });

  takeDrops(section, function () { return busy; }, function (dropped) { takeFile(Array.from(dropped)); });

  App.onLang.push(draw);
  draw();
})();
