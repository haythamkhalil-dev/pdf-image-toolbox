// PDF & Image Toolbox: the Merge screen. pdf-work.js opens and joins the PDFs, and file-list.js has the
// list of files and the buttons, the same as in Images to PDF.
//
// 1. Locked files  asking for the password
// 2. Drawing       showing the pages of every file
// 3. Start

(function () {
  "use strict";

  // tests.html has no Merge screen, so nothing starts there.
  if (!document.getElementById("merge-files")) return;

  const App = window.Toolbox;
  const say = App.say;
  const { make, planStrip, makeSheets, makeUnknownSheet, newFile, openFile, tryPassword } = App.shared;

  // ---------------------------------------------------------------------------
  // 1. Locked files
  // ---------------------------------------------------------------------------

  async function unlock(file) {
    const code = await tryPassword(file);
    if (code === "locked") return;
    if (code) return screen.refuse(file, code);
    if (!screen.files.includes(file)) return;
    screen.changed();
    screen.draw();
    screen.tell("unlocked", { name: file.name });
    const next = findLocked(screen.files);
    if (next) next.row.querySelector("input").focus();
    else document.getElementById(screen.files.length > 1 ? "merge-go" : "merge-add").focus();
  }

  function findLocked(files) {
    return files.find(function (file) { return file.state === "locked"; });
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  function drawStrip(files) {
    const plans = planStrip(files.map(function (file) { return file.pages.length; }));
    let last = 0;
    files.forEach(function (file, i) {
      const ready = file.state === "ready";
      const sheets = ready ? makeSheets(file.pages, plans[i]) : makeUnknownSheet();
      const caption = make("span", "caption", make("b", "", String(i + 1)));
      if (ready) {
        const from = last + 1;
        last += file.pages.length;
        caption.append(" " + say("pageRange", { n: file.pages.length, from: from, to: last }));
      } else if (file.state === "locked") {
        caption.append(" " + say("stripLocked"));
      }
      file.group.className = "group" + (i % 2 ? " soft" : "") + (file.group.classList.contains("pointed") ? " pointed" : "");
      file.group.replaceChildren(sheets, caption);
    });
    return files.map(function (file) { return file.group; });
  }

  // ---------------------------------------------------------------------------
  // 3. Start
  // ---------------------------------------------------------------------------

  const screen = App.startFileList("merge", {
    least: 2,
    texts: { few: "needMore", working: "merging", failed: "errorMerge" },
    newFile: function (source) {
      const file = newFile(source, function () { return unlock(file); });
      return file;
    },
    // The library can load while the user is choosing. If it fails, openFile() reports it.
    prepare: function () { window.PdfWork.loadLibrary().catch(function () {}); },
    open: openFile,
    drawStrip,
    findStop: function (files) {
      const locked = findLocked(files);
      return locked && { error: ["errorStillLocked", { name: locked.name }], field: locked.row.querySelector("input") };
    },
    make: async function (files, onStep) {
      const docs = files.map(function (file) { return file.doc; });
      const bytes = await window.PdfWork.joinPdfs(docs, function (step) {
        return step < docs.length ? onStep("mergingFile", { n: step + 1, total: docs.length }) : onStep("mergingEnd");
      });
      const pages = files.reduce(function (sum, file) { return sum + file.pages.length; }, 0);
      return { bytes, name: "merged.pdf", pages };
    },
  });
})();
