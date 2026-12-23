// PDF Toolbox tests. Serve the folder and open tests.html to run them.
//
// To add one: test("what it checks", function () { equal(actual, expected); });
// A test may be async. Start a new group with group("name").

(async function () {
  "use strict";

  const App = window.PdfToolbox;
  const tests = [];
  let groupName = "";

  function group(name) { groupName = name; }
  function test(name, run) { tests.push({ group: groupName, name, run }); }
  function equal(actual, expected) {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) throw new Error("expected: " + e + "\nactual:   " + a);
  }
  async function read(file) {
    const response = await fetch(file, { cache: "no-store" });
    if (!response.ok) throw new Error(file + ": " + response.status);
    return response.text();
  }

  // Opens the real page in a frame, and gives back its window.
  async function openApp(hash) {
    const frame = document.createElement("iframe");
    frame.title = "The app under test";
    frame.src = "index.html" + (hash || "");
    const loaded = new Promise(function (done) { frame.onload = done; });
    document.body.append(frame);
    await loaded;
    return frame.contentWindow;
  }
  function closeApp(app) { app.frameElement.remove(); }

  // The sample PDFs in test-files/. The password of locked.pdf is "abc".
  async function sample(name) {
    const response = await fetch("test-files/" + name);
    if (!response.ok) throw new Error(name + ": " + response.status);
    return response.arrayBuffer();
  }
  async function until(what, check) {
    for (let i = 0; i < 100; i++) {
      if (check()) return;
      await new Promise(function (done) { setTimeout(done, 30); });
    }
    throw new Error("waited too long for: " + what);
  }

  // ---------------------------------------------------------------------------

  group("Text");

  test("English and Arabic have the same keys", function () {
    equal(Object.keys(App.TEXT.ar).sort(), Object.keys(App.TEXT.en).sort());
  });
  test("no text is empty", function () {
    const empty = [];
    for (const lang in App.TEXT) {
      for (const key in App.TEXT[lang]) {
        const text = App.TEXT[lang][key];
        const forms = typeof text === "string" ? [text] : Object.values(text);
        if (!forms.length || forms.some(function (form) { return !form.trim(); })) empty.push(lang + "." + key);
      }
    }
    equal(empty, []);
  });
  test("both languages fill in the same {values}", function () {
    const values = function (text) {
      const form = typeof text === "string" ? text : text.other;
      return (form.match(/\{\w+\}/g) || []).sort();
    };
    const wrong = Object.keys(App.TEXT.en).filter(function (key) {
      return values(App.TEXT.en[key]).join() !== values(App.TEXT.ar[key]).join();
    });
    equal(wrong, []);
  });
  test("a text with a number uses the right plural form", function () {
    equal([App.say("pages", { n: 1 }), App.say("pages", { n: 2 })], ["1 page", "2 pages"]);
  });
  test("every key used in index.html exists, and its English matches", async function () {
    const page = new DOMParser().parseFromString(await read("index.html"), "text/html");
    const wrong = [];
    for (const el of page.querySelectorAll("[data-i18n]")) {
      if (App.TEXT.en[el.dataset.i18n] !== el.textContent) wrong.push(el.dataset.i18n);
    }
    for (const el of page.querySelectorAll("[data-i18n-label]")) {
      if (App.TEXT.en[el.dataset.i18nLabel] !== el.getAttribute("aria-label")) wrong.push(el.dataset.i18nLabel);
    }
    equal(wrong, []);
  });

  group("Choosing the language");

  test("a saved choice wins", function () { equal(App.pickLang("ar", ["en-US"]), "ar"); });
  test("otherwise the first browser language we have", function () {
    equal(App.pickLang(null, ["fr-FR", "ar-EG", "en"]), "ar");
  });
  test("otherwise English", function () { equal(App.pickLang(null, ["fr"]), "en"); });
  test("a damaged saved value is ignored", function () {
    equal(App.pickLang("toString", ["ar"]), "ar");
  });

  group("Opening a tool");

  test("each tool has its own address", function () {
    equal(App.TOOLS.map(function (t) { return App.toolFromHash("#" + t); }), App.TOOLS);
  });
  test("an empty or unknown address opens the first tool", function () {
    equal([App.toolFromHash(""), App.toolFromHash("#nope")], ["merge", "merge"]);
  });

  group("The real page");

  test("the language button switches text, direction and title, and is remembered", async function () {
    let before = null;
    try { before = localStorage.getItem(App.LANG_KEY); localStorage.setItem(App.LANG_KEY, "en"); } catch (e) {}
    const app = await openApp("#merge");
    const doc = app.document;
    const see = function () {
      return [doc.documentElement.lang, doc.documentElement.dir, doc.querySelector("h1").textContent, doc.title];
    };
    try {
      equal(see(), ["en", "ltr", "Merge PDFs", "Merge PDFs | PDF Toolbox"]);
      doc.getElementById("lang-switch").click();
      equal(see(), ["ar", "rtl", "دمج ملفات PDF", "دمج ملفات PDF | أدوات PDF"]);
      equal(localStorage.getItem(App.LANG_KEY), "ar");
    } finally {
      // Put the tester's own choice back.
      try {
        if (before === null) localStorage.removeItem(App.LANG_KEY);
        else localStorage.setItem(App.LANG_KEY, before);
      } catch (e) {}
      closeApp(app);
    }
  });
  test("a tool link shows only that tool, marks it and moves focus to it", async function () {
    const app = await openApp("#merge");
    const doc = app.document;
    try {
      const changed = new Promise(function (done) { app.addEventListener("hashchange", done); });
      doc.querySelector('.tabs a[href="#split"]').click();
      await changed;
      const shown = Array.from(doc.querySelectorAll("[data-tool]:not([hidden])"), function (s) { return s.dataset.tool; });
      const marked = Array.from(doc.querySelectorAll(".tabs [aria-current]"), function (a) { return a.hash; });
      equal([shown, marked], [["split"], ["#split"]]);
      equal(doc.activeElement === doc.querySelector('[data-tool="split"] h1'), true);
    } finally { closeApp(app); }
  });
  test("nothing is wider than a 320 px screen, in both languages", async function () {
    const app = await openApp("#merge");
    try {
      app.frameElement.style.width = "322px"; // 320 plus the frame's border
      for (const _ of [1, 2]) {
        const root = app.document.documentElement;
        equal(root.scrollWidth <= root.clientWidth, true);
        app.document.getElementById("lang-switch").click();
      }
    } finally { closeApp(app); }
  });
  test("the security rule blocks a request to another site", async function () {
    const app = await openApp("");
    try {
      const blocked = new Promise(function (done) {
        app.document.addEventListener("securitypolicyviolation", function (e) { done(e.effectiveDirective); });
        setTimeout(function () { done("not blocked"); }, 2000);
      });
      // example.invalid can never exist, so nothing is sent even if this fails.
      app.fetch("https://example.invalid/").catch(function () {});
      equal(await blocked, "connect-src");
    } finally { closeApp(app); }
  });

  group("Joining PDFs");

  const Work = window.PdfWork;

  // Joins PDFs given as bytes, and opens the result again.
  async function join(...files) {
    const docs = [];
    for (const file of files) docs.push((await Work.openPdf(file)).doc);
    const bytes = await Work.joinPdfs(docs, function () {});
    const doc = (await Work.openPdf(bytes)).doc;
    const name = window.PDFLib.PDFName.of;
    return {
      doc, name,
      get: function (dict, key) { return dict.lookup(name(key)); },
      // The number of the page that a target ([page, position]) points to.
      pageOf: function (target) {
        return doc.getPages().findIndex(function (page) { return page.ref === target.get(0); }) + 1;
      },
    };
  }
  // Makes a small PDF. change(doc, Lib) can add to it.
  async function makePdf(pages, change) {
    const Lib = await Work.loadLibrary();
    const doc = await Lib.PDFDocument.create({ updateMetadata: false });
    for (const size of pages) doc.addPage(size);
    if (change) await change(doc, Lib);
    return doc.save();
  }
  async function codeOf(promise) {
    try { await promise; } catch (error) { return error.code || error.message; }
    return "no error";
  }

  test("pages come in the order of the files, with their own sizes", async function () {
    const { doc } = await join(await makePdf([[100, 200], [110, 200]]), await makePdf([[300, 100]]));
    equal(doc.getPages().map(function (page) { return page.getWidth(); }), [100, 110, 300]);
  });
  test("a page turned on its side counts as wide", async function () {
    const { pages } = await Work.openPdf(await makePdf([[100, 200]], function (doc, Lib) {
      doc.getPage(0).setRotation(Lib.degrees(90));
    }));
    equal(pages, [{ width: 200, height: 100 }]);
  });
  test("links between pages go to the right page, and no hidden pages are left", async function () {
    const { doc, name, get, pageOf } = await join(await makePdf([[100, 100]]), await sample("links.pdf"));
    const links = doc.getPage(1).node.Annots();
    const targets = [];
    for (let i = 0; i < links.size(); i++) targets.push(pageOf(get(links.lookup(i), "Dest")));
    equal(targets, [3, 4, 5, 6, 7]);
    const all = doc.context.enumerateIndirectObjects().filter(function (pair) {
      return pair[1] instanceof window.PDFLib.PDFDict && pair[1].get(name("Type")) === name("Page");
    });
    equal([all.length, doc.getPageCount()], [7, 7]);
  });
  test("a link to a named place keeps working, even when two files use the same name", async function () {
    const file = await makePdf([[100, 100], [100, 100]], function (doc, Lib) {
      const [first, second] = doc.getPages();
      const to = Lib.PDFString.of("chapter");
      first.node.set(Lib.PDFName.of("Annots"), doc.context.obj([
        { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], Dest: to },
        { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], A: { S: "GoTo", D: to } },
      ]));
      doc.catalog.set(Lib.PDFName.of("Names"), doc.context.obj({
        Dests: { Kids: [{ Names: [to, { D: [second.ref, "Fit"] }] }] },
      }));
    });
    const { doc, get, pageOf } = await join(file, file);
    const targets = [0, 2].flatMap(function (page) {
      const links = doc.getPage(page).node.Annots();
      return [pageOf(get(links.lookup(0), "Dest")), pageOf(get(get(links.lookup(1), "A"), "D"))];
    });
    equal(targets, [2, 2, 4, 4]);
  });
  test("bookmarks of all files are kept, with their levels", async function () {
    const links = await sample("links.pdf");
    const { doc, get, pageOf } = await join(links, links);
    const read = function (parent) {
      const level = [];
      for (let mark = get(parent, "First"); mark; mark = get(mark, "Next")) {
        level.push(get(mark, "Title").decodeText().replace("chapter ", "") + ":" + pageOf(get(mark, "Dest")));
        level.push(...read(mark).map(function (kid) { return "-" + kid; }));
      }
      return level;
    };
    equal(read(get(doc.catalog, "Outlines")), [
      "B 1:1", "-B 2:2", "B 3:3", "-B 4:4", "B 5:5", "-B 6:6",
      "B 1:7", "-B 2:8", "B 3:9", "-B 4:10", "B 5:11", "-B 6:12",
    ]);
  });
  test("form fields can still be filled in, separately for each file", async function () {
    const form = await sample("form.pdf");
    const alone = (await join(form, await makePdf([[100, 100]]))).doc.getForm();
    equal(alone.getTextField("name").getText(), "Sample One");
    const both = (await join(form, form)).doc.getForm();
    both.getTextField("file1.name").setText("changed");
    equal([both.getTextField("file1.name").getText(), both.getTextField("file2.name").getText()], ["changed", "Sample One"]);
  });
  test("a signature is noticed, and stays only as a picture", async function () {
    const signed = await sample("signed.pdf");
    equal((await Work.openPdf(signed)).notes, ["signed"]);
    const { doc, get } = await join(signed, signed);
    const item = doc.getPage(0).node.Annots().lookup(0);
    equal([String(get(item, "Subtype")), Boolean(get(item, "AP")), Boolean(get(item, "V"))], ["/Stamp", true, false]);
    equal(doc.getForm().getFields().map(function (field) { return field.getName(); }), ["file1.note", "file2.note"]);
  });
  test("a hidden layer stays hidden", async function () {
    const file = await makePdf([[100, 100]], function (doc, Lib) {
      const layer = doc.context.register(doc.context.obj({ Type: "OCG", Name: Lib.PDFString.of("draft") }));
      doc.catalog.set(Lib.PDFName.of("OCProperties"), doc.context.obj({ OCGs: [layer], D: { BaseState: "OFF" } }));
    });
    const { doc, get } = await join(file, await makePdf([[100, 100]]));
    const layers = get(doc.catalog, "OCProperties");
    equal(get(get(layers, "D"), "OFF").get(0) === get(layers, "OCGs").get(0), true);
  });
  test("the result has no title, author, program name or dates", async function () {
    const { doc } = await join(await sample("form.pdf"), await sample("links.pdf"));
    equal([doc.context.trailerInfo.Info === undefined, doc.catalog.has(window.PDFLib.PDFName.of("Metadata"))], [true, false]);
  });
  test("a locked PDF opens only with its password, and the result has none", async function () {
    const locked = await sample("locked.pdf");
    equal([await codeOf(Work.openPdf(locked)), await codeOf(Work.openPdf(locked, "no"))], ["locked", "wrongPassword"]);
    const open = await Work.openPdf(locked, "abc");
    equal([open.pages.length, open.notes], [6, ["protected"]]);
    const result = await Work.openPdf(await Work.joinPdfs([open.doc, open.doc], function () {}));
    equal([result.pages.length, result.notes], [12, []]);
  });
  test("files that can't be used are told apart", async function () {
    const text = new TextEncoder().encode("Just some text, not a PDF.");
    const links = await sample("links.pdf");
    equal([
      await codeOf(Work.openPdf(text)), await codeOf(Work.openPdf(new ArrayBuffer(0))),
      await codeOf(Work.openPdf(links.slice(0, 400))),
    ], ["notPdf", "notPdf", "damaged"]);
  });
  test("missing pages and missing page contents are noticed", async function () {
    const lostPage = await makePdf([[100, 100], [100, 100]], function (doc) {
      doc.context.delete(doc.getPage(1).ref);
    });
    const lostContents = await makePdf([[100, 100]], function (doc, Lib) {
      doc.getPage(0).node.set(Lib.PDFName.of("Contents"), doc.context.nextRef());
    });
    equal([(await Work.openPdf(lostPage)).notes, (await Work.openPdf(lostContents)).notes], [["incomplete"], ["incomplete"]]);
  });

  group("The page strip");

  test("short files are drawn whole", function () {
    equal(App.planStrip([1, 12]), [{ start: 1, skipped: 0, end: 0 }, { start: 12, skipped: 0, end: 0 }]);
  });
  test("a long file shows its first and last pages, and how many are left out", function () {
    equal(App.planStrip([100]), [{ start: 10, skipped: 89, end: 1 }]);
  });
  test("many files share the room, and no page is lost from the count", function () {
    const counts = [100, 2, 50, 9, 30, 4, 7, 13];
    const plans = App.planStrip(counts);
    equal(plans.map(function (p) { return p.start + p.skipped + p.end; }), counts);
    const sheets = plans.reduce(function (sum, p) { return sum + p.start + p.end + (p.skipped ? 1 : 0); }, 0);
    equal(sheets <= 48, true);
  });

  group("The Merge screen");

  // Opens the page in English, and gives helpers to use it like a person would.
  async function openMerge() {
    const app = await openApp("#merge");
    const doc = app.document;
    if (doc.documentElement.lang !== "en") doc.getElementById("lang-switch").click();
    // Keep the test from saving merged.pdf on the tester's computer.
    doc.addEventListener("click", function (event) {
      if (event.target.closest("a[download]")) event.preventDefault();
    }, true);
    const all = function (selector) { return Array.from(doc.querySelectorAll(selector)); };
    return {
      app, doc, all,
      find: function (selector) { return doc.querySelector(selector); },
      texts: function (selector) {
        // Without the invisible marks around file names.
        return all(selector).map(function (el) { return el.textContent.replace(/[\u2066-\u2069]/g, ""); });
      },
      // Each file is [name, bytes].
      add: async function (...files) {
        const chosen = new app.DataTransfer();
        for (const [name, bytes] of files) chosen.items.add(new app.File([bytes], name));
        const input = doc.getElementById("merge-input");
        input.files = chosen.files;
        input.dispatchEvent(new app.Event("change"));
        await until("the files to open", function () {
          return !all(".facts").some(function (el) { return el.textContent.includes("Opening"); });
        });
      },
      close: function () {
        if (App.pickLang(null, navigator.languages) !== "en") {
          try { localStorage.removeItem(App.LANG_KEY); } catch (e) {}
        }
        closeApp(app);
      },
    };
  }

  test("it starts with one button, and offers merging from two files on", async function () {
    const page = await openMerge();
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#merge-empty").hidden], [["Add PDFs"], false]);
      await page.add(["a.pdf", await makePdf([[100, 200]])]);
      equal([shown(), page.texts("#merge-status")], [["Add PDFs"], ["Add one more PDF to merge."]]);
      await page.add(["b.pdf", await makePdf([[200, 100], [100, 200]])]);
      equal(shown(), ["Merge and download", "Add PDFs", "Remove all"]);
      equal(page.texts(".caption"), ["1 page 1", "2 pages 2–3"]);
    } finally { page.close(); }
  });
  test("files can be moved and removed, and the keyboard focus stays with them", async function () {
    const page = await openMerge();
    const one = await makePdf([[100, 100]]);
    const focused = function () { return page.doc.activeElement.getAttribute("aria-label").replace(/[\u2066-\u2069]/g, ""); };
    try {
      await page.add(["a.pdf", one], ["b.pdf", one], ["c.pdf", one]);
      const press = function (row, button) {
        const el = page.all(".file")[row].querySelector("." + button);
        el.focus();
        el.click();
      };
      press(2, "up");
      equal([page.texts(".file-name"), focused()], [["a.pdf", "c.pdf", "b.pdf"], "Move c.pdf up"]);
      press(1, "up"); // now first, so "up" is off and "down" gets the focus
      equal([page.texts(".file-name"), focused()], [["c.pdf", "a.pdf", "b.pdf"], "Move c.pdf down"]);
      equal(page.texts("#merge-said"), ["c.pdf is now number 1 of 3."]);
      press(1, "remove");
      equal([page.texts(".file-name"), focused()], [["c.pdf", "b.pdf"], "Remove b.pdf"]);
      page.find("#merge-clear").click();
      equal([page.all(".file").length, page.doc.activeElement.id], [0, "merge-add"]);
    } finally { page.close(); }
  });
  test("merging gives one PDF in the shown order, and a change afterwards takes it away", async function () {
    const page = await openMerge();
    try {
      await page.add(["a.pdf", await makePdf([[100, 200]])], ["b.pdf", await makePdf([[300, 200], [310, 200]])]);
      page.all(".file")[1].querySelector(".up").click();
      page.find("#merge-go").click();
      await until("the result", function () { return page.find("#merge-status a"); });
      const link = page.find("#merge-status a");
      const bytes = await (await fetch(link.href)).arrayBuffer();
      const { pages } = await Work.openPdf(bytes);
      equal([link.download, pages.map(function (p) { return p.width; })], ["merged.pdf", [300, 310, 100]]);
      page.all(".file")[0].querySelector(".down").click();
      equal(page.find("#merge-status a"), null);
    } finally { page.close(); }
  });
  test("a locked file asks for its password before merging", async function () {
    const page = await openMerge();
    try {
      await page.add(["a.pdf", await makePdf([[100, 200]])], ["secret.pdf", await sample("locked.pdf")]);
      page.find("#merge-go").click();
      await until("the message", function () { return page.texts("#merge-problems li").length; });
      equal(page.texts("#merge-problems li"), ["Enter the password for secret.pdf, or remove it."]);
      const lock = page.all(".lock")[1];
      const field = lock.querySelector("input");
      equal(page.doc.activeElement === field, true);
      const send = function (password) { field.value = password; lock.requestSubmit(); };
      send("no");
      await until("the refusal", function () { return field.getAttribute("aria-invalid") === "true"; });
      equal(lock.querySelector(".wrong").textContent, App.TEXT.en.wrongPassword);
      send("abc");
      await until("the file to open", function () { return lock.hidden; });
      equal([page.texts(".caption"), page.doc.activeElement.id, page.all("#merge-problems li").length],
        [["1 page 1", "2 pages 2–7"], "merge-go", 0]);
    } finally { page.close(); }
  });
  test("files that aren't PDFs are left out, by name", async function () {
    const page = await openMerge();
    try {
      await page.add(["photo.jpg", "not a pdf"], ["a.pdf", await makePdf([[100, 200]])]);
      equal([page.texts(".file-name"), page.texts("#merge-problems li")],
        [["a.pdf"], ["photo.jpg wasn't added, because it isn't a PDF."]]);
    } finally { page.close(); }
  });
  test("the files stay when the language changes, and nothing is wider than 320 px", async function () {
    const page = await openMerge();
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await makePdf(Array(40).fill([100, 200]))],
        ["عقد.pdf", await sample("locked.pdf")], ["signed.pdf", await sample("signed.pdf")]);
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        equal([root.scrollWidth <= root.clientWidth, page.all(".file").length], [true, 3]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal(page.texts(".caption"), ["1 صفحات 1–40", "2 مقفل", "3 صفحة 41"]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("House rules");

  test("no address of another site in the app's files", async function () {
    const found = [];
    for (const file of ["index.html", "style.css", "app.js", "pdf-work.js", "merge.js"]) {
      for (const url of (await read(file)).match(/(https?:)?\/\/[a-z0-9-]+\.[a-z]+/gi) || []) found.push(file + ": " + url);
    }
    equal(found, []);
  });
  test("style.css uses start and end, never left and right", async function () {
    const css = (await read("style.css")).replace(/\/\*[\s\S]*?\*\//g, "");
    equal(css.match(/\b(left|right)\b/g) || [], []);
  });
  test("colors have enough contrast in light and dark", async function () {
    const css = await read("style.css");
    const blocks = css.match(/:root \{[^}]*--ground[^}]*\}/g);
    equal(blocks.length, 2);
    const pairs = [
      ["text", "ground", 4.5], ["text", "surface", 4.5], ["muted", "ground", 4.5], ["muted", "surface", 4.5],
      ["accent", "ground", 4.5], ["accent", "surface", 4.5], ["on-accent", "accent", 4.5],
      ["text", "accent-soft", 4.5], ["danger", "ground", 4.5], ["danger", "surface", 4.5], ["edge", "ground", 3], ["edge", "surface", 3],
    ];
    const low = [];
    blocks.forEach(function (block, i) {
      const color = function (name) { return block.match(new RegExp("--" + name + ": (#[0-9a-f]{6})"))[1]; };
      for (const [front, back, least] of pairs) {
        const ratio = contrast(color(front), color(back));
        if (ratio < least) low.push([i ? "dark" : "light", front, back, ratio.toFixed(2)].join(" "));
      }
    });
    equal(low, []);
  });

  // The WCAG formula.
  function contrast(a, b) {
    const light = function (hex) {
      const [r, g, b] = [1, 3, 5].map(function (i) {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [dark, bright] = [light(a), light(b)].sort(function (x, y) { return x - y; });
    return (bright + 0.05) / (dark + 0.05);
  }

  // ---------------------------------------------------------------------------
  // Run them one by one and show the result.
  // ---------------------------------------------------------------------------

  const results = document.getElementById("results");
  let failed = 0;
  let list = null;
  let shownGroup = null;
  for (const t of tests) {
    if (t.group !== shownGroup) {
      shownGroup = t.group;
      const heading = document.createElement("h2");
      heading.textContent = t.group;
      list = document.createElement("ul");
      results.append(heading, list);
    }
    const item = document.createElement("li");
    try {
      await t.run();
      item.textContent = "✓ " + t.name;
    } catch (error) {
      failed++;
      item.className = "fail";
      item.textContent = "✗ FAILED: " + t.name;
      const detail = document.createElement("pre");
      detail.textContent = error.message;
      item.append(detail);
    }
    list.append(item);
  }
  const summary = document.getElementById("summary");
  summary.textContent = failed ? failed + " of " + tests.length + " tests failed" : "All " + tests.length + " tests passed";
  summary.style.color = failed ? "light-dark(#b42318, #ff8a80)" : "light-dark(#1a7f37, #5fd18a)";
})();
