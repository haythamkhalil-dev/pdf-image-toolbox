// PDF & Image Toolbox: the Password screen. password-work.js locks the PDF, and one-file.js has the file, the messages and the buttons, the
// same as in Split.
//
// A password that is typed wrong would lock everyone out. So it's typed twice, or shown.
//
// 1. Password  what the user typed, and what's wrong with it
// 2. Drawing   what people see with the password, and without it
// 3. Start

(function () {
  "use strict";

  const App = window.Toolbox;

  // tests.html has no such screen, so nothing starts there.
  if (!document.getElementById("password-form")) return;

  const say = App.say, Work = window.PasswordWork;
  const { makeIcon, planStrip, makeSheets, makeUnknownSheet, makeGroup, drawFile, sizeText, baseName, sayAgain } = App.shared;

  const find = function (name) { return document.getElementById("password-" + name); };
  const strip = find("strip"), sum = find("sum"), form = find("form"), goButton = find("go"), old = find("old"), fields = find("fields");
  const first = find("first"), second = find("second"), secondPart = find("again"), show = find("show"), weak = find("weak"), wrong = find("wrong");
  const [remove, change] = old.querySelectorAll("input");

  // ---------------------------------------------------------------------------
  // 1. Password
  // ---------------------------------------------------------------------------

  // Only a file that has a password can lose it.
  function isRemoving(file) { return Boolean(file.password) && remove.checked; }

  // Gives the text key of what's missing, or null when the password can be used.
  function findWrong() {
    if (!window.PdfWork.plainPassword(first.value)) return "errorNoPassword";
    return show.checked || first.value === second.value ? null : "errorNotSame";
  }

  // What's wrong shows when the user goes on, not while typing.
  let isStrict = false;
  // Every password is easy to guess at first. So the warning waits for a pause in the typing, and goes as soon as the password is good enough. It's
  // right under the field: on phones, the keyboard leaves no room for the sentence at the top.
  const PAUSE = 600; // milliseconds
  let isSlow = false, pausing = 0;
  function waitForPause() {
    if (!Work.isWeak(first.value)) isSlow = false;
    clearTimeout(pausing);
    pausing = setTimeout(function () {
      isSlow = true;
      drawFields();
    }, PAUSE);
  }
  function drawFields() {
    secondPart.hidden = show.checked;
    for (const field of [first, second]) {
      field.type = show.checked ? "text" : "password";
      field.dir = show.checked ? "auto" : ""; // dots have no direction
    }
    const warning = isSlow && first.value && Work.isWeak(first.value) ? say("weakPassword") : "";
    if (weak.textContent !== warning) weak.textContent = warning;
    const code = isStrict && findWrong(), text = code ? say(code) : "";
    if (wrong.textContent !== text) wrong.textContent = text;
    first.setAttribute("aria-invalid", String(code === "errorNoPassword"));
    second.setAttribute("aria-invalid", String(code === "errorNotSame"));
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  function draw(file) {
    const isOpen = isRemoving(file), code = findWrong();
    old.hidden = !file.password;
    fields.hidden = isOpen;
    drawFields();
    goButton.textContent = say(isOpen ? "unlockGo" : "passwordGo");
    drawStrip(file, isOpen, !isOpen && !code);
    sum.textContent = say(isOpen ? "sumOpen" : code === "errorNoPassword" ? "sumNoPassword" : code ? "sumTypeAgain" : "sumLocked");
    file.notes = file.first.map(function (note) { return note === "protected" && !isOpen ? "newLock" : note; });
    drawFile(file);
  }

  // A locked file is one dashed sheet, as in Merge. Before there is a password, the pages are only outlines.
  function drawStrip(file, isOpen, isLocked) {
    const count = file.pages.length, pages = makeSheets(file.pages, planStrip([count])[0]);
    const groups = [makeGroup(pages, isOpen || isLocked ? "" : "plain", say(...isLocked ? ["withPassword"] : ["pageRange", { n: count, from: 1, to: count }]))];
    if (isLocked) {
      const sheets = makeUnknownSheet();
      sheets.firstChild.append(makeIcon("lock"));
      groups.push(makeGroup(sheets, "", say("withoutPassword")));
    }
    strip.replaceChildren(...groups);
  }

  // ---------------------------------------------------------------------------
  // 3. Start
  // ---------------------------------------------------------------------------

  const screen = App.startOneFile("password", {
    texts: { choose: "choosePdf", other: "chooseOther", working: "savingDetails", manyFiles: "errorOnePdf" },
    field: { focus: function () { (fields.hidden ? remove : first).focus(); } },
    typeFirst: true,
    prepare: async function (file) {
      file.first = [...file.notes.map(function (note) { return note === "attachments" ? "keptFiles" : note; }), ...window.PdfDetails.readMarks(file.doc)];
      file.doc = null; // it takes a lot of memory, and only its pages are needed here
      window.PdfPictures.loadLibrary().catch(function () {}); // checks the new PDF. It can load while the user is typing
    },
    opened: function () {
      remove.checked = true;
      isStrict = false;
    },
    draw,
    findStop: function (file) {
      const code = isRemoving(file) ? null : findWrong();
      if (!code) return null;
      isStrict = true;
      drawFields();
      sayAgain(wrong, wrong.textContent);
      return code === "errorNotSame" ? second : first;
    },
    make: async function (file, onStep) {
      const bytes = await file.source.arrayBuffer().catch(function () { throw window.PdfWork.problem("unreadable"); });
      const password = isRemoving(file) ? "" : first.value;
      const pdf = await Work.setPassword(bytes, file.password, password, onStep);
      return { bytes: pdf, name: baseName(file.name, "file") + (password ? "-locked.pdf" : "-unlocked.pdf"), pages: file.pages.length, isLocked: Boolean(password) };
    },
    ready: function ({ pages, size, isLocked }) {
      return say("pdfReady", { pages: say("pages", { n: pages }), size: sizeText(size) }) + (isLocked ? " " + say("lockChecked") : "");
    },
    failed: function (error) { return error.code === "unreadable" ? "errorUnreadable" : "errorDetails"; },
  });

  function update() {
    screen.changed();
    screen.draw();
    screen.saySum();
  }
  for (const field of [first, second]) {
    field.addEventListener("input", function () {
      if (!findWrong()) isStrict = false;
      update();
    });
  }
  first.addEventListener("input", waitForPause);
  // The second field is wrong as soon as the user leaves it.
  second.addEventListener("change", function () {
    if (second.value) isStrict = true;
    screen.draw();
  });
  show.addEventListener("change", function () {
    isStrict = false;
    second.value = ""; // it would be the old one later
    update();
  });
  find("suggest").addEventListener("click", function () {
    first.value = Work.suggest();
    second.value = "";
    show.checked = true;
    isStrict = false;
    update();
  });
  for (const radio of [remove, change]) {
    radio.addEventListener("change", function () {
      isStrict = false;
      update();
    });
  }
})();
