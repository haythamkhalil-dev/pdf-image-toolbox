// PDF & Image Toolbox tests. Serve the folder and open tests.html to run them.
//
// To add one: test("what it checks", function () { equal(actual, expected); });
// A test may be async. Start a new group with group("name").
//
// tests.html?part=2/4 runs only the second quarter of them, so that several windows can share the work.

(async function () {
  "use strict";

  // The files on the server are tested, not the copy that sw.js made of them earlier.
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) await registration.unregister();
    location.reload();
    return;
  }

  const App = window.Toolbox;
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

  // The samples in test-files/. The password of locked.pdf is "abc".
  async function sample(name) {
    const response = await fetch("test-files/" + name);
    if (!response.ok) throw new Error(name + ": " + response.status);
    return response.arrayBuffer();
  }
  async function until(what, check, seconds = 3) {
    for (let i = 0; i < seconds * 33; i++) {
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
      equal(see(), ["en", "ltr", "Merge PDFs", "Merge PDFs | PDF & Image Toolbox"]);
      doc.getElementById("lang-switch").click();
      equal(see(), ["ar", "rtl", "دمج ملفات PDF", "دمج ملفات PDF | أدوات PDF والصور"]);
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
  test("on a small phone the chosen tool's link is always in sight, in both languages", async function () {
    const app = await openApp("#details");
    try {
      app.frameElement.style.width = "322px";
      await app.document.fonts.ready;
      const tabs = app.document.querySelector(".tabs"), lost = [];
      for (const _ of [1, 2]) {
        for (const tool of App.TOOLS) {
          app.location.hash = tool;
          await until(tool, function () { return tabs.querySelector("[aria-current]").hash === "#" + tool; });
          const link = tabs.querySelector("[aria-current]").getBoundingClientRect(), line = tabs.getBoundingClientRect();
          if (link.left < line.left || link.right > line.right) lost.push(app.document.documentElement.lang + " " + tool);
        }
        app.document.getElementById("lang-switch").click();
      }
      equal(lost, []);
      // More links fade out at the end where they are.
      const ends = async function (tool) {
        app.location.hash = tool;
        await until(tool, function () { return tabs.querySelector("[aria-current]").hash === "#" + tool; });
        return ["more-before", "more-after"].map(function (name) { return tabs.classList.contains(name); });
      };
      equal([await ends("merge"), await ends("details")], [[false, true], [true, false]]);
    } finally { closeApp(app); }
  });
  test("the chosen tool's link comes back in sight when a font arrives late and makes it wider", async function () {
    const app = await openApp("#details");
    try {
      app.frameElement.style.width = "322px";
      await app.document.fonts.ready;
      const tabs = app.document.querySelector(".tabs"), link = tabs.querySelector("[aria-current]");
      const isSeen = function () { return link.getBoundingClientRect().left >= tabs.getBoundingClientRect().left && link.getBoundingClientRect().right <= tabs.getBoundingClientRect().right; };
      app.location.hash = "merge";
      await until("the other tool", function () { return tabs.scrollLeft === 0; });
      const first = tabs.querySelector("a");
      first.style.marginInlineStart = "400px"; // as if everything got wider
      equal(first.getBoundingClientRect().right <= tabs.getBoundingClientRect().right, false);
      app.document.fonts.dispatchEvent(new app.Event("loadingdone"));
      equal([first.getBoundingClientRect().right <= tabs.getBoundingClientRect().right, isSeen()], [true, false]);
    } finally { closeApp(app); }
  });
  test("on the first screens, the button is in the drop area, and the text doesn't touch it", async function () {
    const app = await openApp("");
    const wrong = [];
    try {
      await app.document.fonts.ready;
      for (const width of [322, 900]) {
        app.frameElement.style.cssText = "max-width: none; width: " + width + "px";
        for (const _ of [1, 2]) {
          for (const tool of App.TOOLS) {
            app.location.hash = tool;
            const section = app.document.querySelector('[data-tool="' + tool + '"]');
            await until(tool, function () { return !section.hidden; });
            const box = function (el) { return el.getBoundingClientRect(); };
            const shown = function (selector) { return Array.from(section.querySelectorAll(selector)).filter(function (el) { return el.getClientRects().length; }); };
            const area = box(shown(".empty")[0]), button = box(shown(".actions .button")[0]);
            const inside = button.left > area.left && button.right < area.right && button.top > area.top && button.bottom < area.bottom;
            const clear = shown(".empty > *").every(function (el) {
              const { left, right, bottom } = box(el);
              return bottom < button.top || right < button.left || left > button.right;
            });
            if (!inside || !clear) wrong.push([width, app.document.documentElement.lang, tool, inside, clear].join(" "));
          }
          app.document.getElementById("lang-switch").click();
        }
      }
      equal(wrong, []);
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

  test("a page keeps its last byte, also when it looks like a line break", async function () {
    // The length comes after the stream here, as LibreOffice writes it.
    const lengths = [];
    for (const end of ["\r", "\n", "\r\n", "x", ""]) {
      const text = "(some text) Tj" + end;
      const { doc } = await Work.openPdf(new TextEncoder().encode(
        "%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1/MediaBox[0 0 9 9]>>\nendobj\n" +
        "3 0 obj\n<</Type/Page/Parent 2 0 R/Contents 4 0 R>>\nendobj\n4 0 obj\n<</Length 5 0 R>>\nstream\n" + text +
        "\nendstream\nendobj\n5 0 obj\n" + text.length + "\nendobj\ntrailer\n<</Root 1 0 R>>\n"));
      lengths.push(doc.getPage(0).node.Contents().getContentsSize() - text.length);
    }
    equal(lengths, [0, 0, 0, 0, 0]);
  });
  test("a PDF with very many objects is saved quickly, and nothing gets mixed up", async function () {
    const bytes = await makePdf([[100, 100]], function (doc) {
      const list = [];
      for (let i = 0; i < 30000; i++) list.push(doc.context.register(doc.context.obj({ Number: i })));
      doc.catalog.set(window.PDFLib.PDFName.of("Many"), doc.context.obj(list));
    });
    const { doc } = await Work.openPdf(bytes), started = performance.now();
    const again = (await Work.openPdf(await doc.save({ useObjectStreams: true }))).doc, name = window.PDFLib.PDFName.of;
    const list = again.catalog.lookup(name("Many")), numbers = [0, 1, 14999, 29999].map(function (i) { return list.lookup(i).lookup(name("Number")).asNumber(); });
    equal([numbers, performance.now() - started < 4000], [[0, 1, 14999, 29999], true]); // it took 6 seconds before, and four times as long for each doubling
  });

  group("Taking pages out of a PDF");

  // Takes pages out of a PDF given as bytes, and opens the result again, like join().
  async function take(file, numbers) {
    const bytes = await Work.takePages((await Work.openPdf(file)).doc, numbers);
    const { doc, pages } = await Work.openPdf(bytes);
    const name = window.PDFLib.PDFName.of;
    return {
      doc, name, bytes, pages,
      get: function (dict, key) { return dict.lookup(name(key)); },
      pageOf: function (target) {
        return doc.getPages().findIndex(function (page) { return page.ref === target.get(0); }) + 1;
      },
    };
  }
  // Every text and stream in a PDF, also in objects that nothing uses.
  function everythingIn(doc) {
    const Lib = window.PDFLib;
    return doc.context.enumerateIndirectObjects().map(function (pair) {
      if (!(pair[1] instanceof Lib.PDFRawStream)) return String(pair[1]);
      const isJpg = String(pair[1].dict.get(Lib.PDFName.of("Filter"))).includes("DCTDecode");
      const bytes = isJpg ? pair[1].getContents() : Lib.decodePDFRawStream(pair[1]).decode();
      return pair[1].dict + new TextDecoder("latin1").decode(bytes);
    }).join("\n");
  }

  test("pages come in the order asked for", async function () {
    const file = await makePdf([[101, 200], [102, 200], [103, 200], [104, 200]]);
    const { pages } = await take(file, [4, 1, 2]);
    equal(pages.map(function (page) { return page.width; }), [104, 101, 102]);
  });
  test("the same open file can be split again and again", async function () {
    const { doc } = await Work.openPdf(await sample("links.pdf"));
    const counts = [];
    for (const numbers of [[1, 2], [6], [1, 2, 3, 4, 5, 6]]) {
      counts.push((await Work.openPdf(await Work.takePages(doc, numbers))).pages.length);
    }
    equal(counts, [2, 1, 6]);
  });
  test("links to pages that were left out go away, the others still work", async function () {
    const { doc, get, pageOf } = await take(await sample("links.pdf"), [1, 3, 6]); // page 1 links to 2, 3, 4, 5 and 6
    const links = doc.getPage(0).node.Annots();
    const targets = [];
    for (let i = 0; i < links.size(); i++) targets.push(pageOf(get(links.lookup(i), "Dest")));
    equal(targets, [2, 3]);
  });
  test("a link to a page's position goes to the right page", async function () {
    const file = await makePdf([[100, 100], [100, 100], [100, 100]], function (doc, Lib) {
      doc.getPage(2).node.set(Lib.PDFName.of("Annots"), doc.context.obj([
        { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], Dest: [1, "Fit"] }, // counted from 0: page 2
      ]));
    });
    const { doc, get, pageOf } = await take(file, [3, 2]);
    equal(pageOf(get(doc.getPage(0).node.Annots().lookup(0), "Dest")), 2);
  });
  test("bookmarks are kept for the pages that are, with the ones above them", async function () {
    const { doc, get, pageOf } = await take(await sample("links.pdf"), [3, 6]);
    const first = get(get(doc.catalog, "Outlines"), "First");
    const second = get(first, "Next");
    const title = function (mark) { return get(mark, "Title").decodeText(); };
    equal([title(first), pageOf(get(first, "Dest")), title(second), get(second, "Dest") === undefined, get(second, "Next") === undefined],
      ["B chapter 3", 1, "B chapter 5", true, true]);
    const below = get(second, "First");
    equal([title(below), pageOf(get(below, "Dest"))], ["B chapter 6", 2]);
  });
  test("nothing of the other pages is left in the file", async function () {
    // Each page has its own text, image, form field and part of a shared field. All pages use
    // one list of images, and there are accessibility tags with the text of every page.
    const file = await makePdf([[100, 100], [100, 100], [100, 100]], function (doc, Lib) {
      const context = doc.context, name = Lib.PDFName.of, text = Lib.PDFString.of;
      const pages = doc.getPages();
      const images = {};
      pages.forEach(function (_, i) {
        images["Im" + i] = context.register(context.stream("image-of-page-" + (i + 1),
          { Type: "XObject", Subtype: "Image", Width: 1, Height: 1, ColorSpace: "DeviceGray", BitsPerComponent: 8 }));
      });
      const shared = context.register(context.obj({ XObject: images }));
      const drawings = pages.map(function (_, i) {
        return context.register(context.stream("/Im" + i + " Do", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 9, 9], Resources: shared }));
      });
      drawings.forEach(function (ref, i) { context.lookup(shared).lookup(name("XObject")).set(name("Fm" + i), ref); });
      const field = context.nextRef();
      const tags = pages.map(function (page, i) {
        return context.register(context.obj({ Type: "StructElem", S: "P", Pg: page.ref, ActualText: text("tag-of-page-" + (i + 1)) }));
      });
      const parts = [], own = [];
      pages.forEach(function (page, i) {
        const n = i + 1;
        parts.push(context.register(context.obj({ Type: "Annot", Subtype: "Widget", Parent: field, Rect: [0, 0, 9, 9], TU: text("part-of-page-" + n) })));
        own.push(context.register(context.obj({ Type: "Annot", Subtype: "Widget", FT: "Tx", T: text("own" + n), V: text("value-of-page-" + n), Rect: [0, 0, 9, 9] })));
        const links = pages.map(function (other, j) {
          return { Type: "Annot", Subtype: "Link", Rect: [0, 0, 9, 9], A: { S: "GoTo", D: [other.ref, "Fit"], SD: [tags[j], "Fit"] } };
        });
        page.node.set(name("Resources"), shared);
        page.node.set(name("Contents"), context.register(context.stream("(text-of-page-" + n + ") Tj /Fm" + i + " Do")));
        page.node.set(name("Annots"), context.obj([parts[i], own[i], ...links]));
      });
      context.assign(field, context.obj({ FT: "Tx", T: text("shared"), Kids: parts }));
      doc.catalog.set(name("AcroForm"), context.obj({ Fields: [field, ...own] }));
      doc.catalog.set(name("StructTreeRoot"), context.register(context.obj({ Type: "StructTreeRoot", K: tags })));
    });
    const found = async function (numbers) {
      const { doc } = await take(file, numbers);
      return Array.from(new Set(everythingIn(doc).match(/[a-z]+-of-page-\d/g))).sort();
    };
    equal(await found([2]), ["image-of-page-2", "part-of-page-2", "text-of-page-2", "value-of-page-2"]);
    equal((await found([1, 3])).length, 8);
    const { doc } = await take(file, [2]);
    equal(doc.getForm().getFields().map(function (f) { return f.getName() + " " + f.acroField.getWidgets().length; }), ["shared 1", "own2 1"]);
  });
  test("a page keeps the images it uses without naming them directly", async function () {
    // The drawing has no list of its own, so its image is found through the page's list.
    const file = await makePdf([[100, 100], [100, 100]], function (doc, Lib) {
      const context = doc.context;
      const image = context.register(context.stream("the-image", { Type: "XObject", Subtype: "Image", Width: 1, Height: 1, ColorSpace: "DeviceGray", BitsPerComponent: 8 }));
      const drawing = context.register(context.stream("/A#20b Do", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 9, 9] }));
      const page = doc.getPage(0).node;
      page.set(Lib.PDFName.of("Resources"), context.obj({ XObject: { Fm: drawing } }));
      page.Resources().lookup(Lib.PDFName.of("XObject")).set(Lib.PDFName.of("A b"), image);
      page.set(Lib.PDFName.of("Contents"), context.register(context.stream("/Fm Do")));
    });
    equal(everythingIn((await take(file, [1])).doc).includes("the-image"), true);
  });
  test("form fields, signatures and passwords are treated as in Merge", async function () {
    equal((await take(await sample("form.pdf"), [1])).doc.getForm().getTextField("name").getText(), "Sample One");
    const signed = await take(await sample("signed.pdf"), [1]);
    const item = signed.doc.getPage(0).node.Annots().lookup(0);
    equal([String(signed.get(item, "Subtype")), Boolean(signed.get(item, "V"))], ["/Stamp", false]);
    const open = await Work.openPdf(await sample("locked.pdf"), "abc");
    const { pages, notes } = await Work.openPdf(await Work.takePages(open.doc, [2, 3]));
    equal([pages.length, notes], [2, []]);
  });

  group("Turning and moving pages");

  test("pages are turned further from how they were, in their new order", async function () {
    // Page 1 gets its turn from the list above it, page 3 has a broken one, and page 4 a negative one.
    const file = await makePdf([[101, 200], [102, 200], [103, 200], [104, 200]], function (doc, Lib) {
      doc.catalog.Pages().set(Lib.PDFName.of("Rotate"), Lib.PDFNumber.of(90));
      for (const [i, angle] of [[1, 180], [2, 45], [3, -90]]) doc.getPage(i).node.set(Lib.PDFName.of("Rotate"), Lib.PDFNumber.of(angle));
    });
    const { doc } = await Work.openPdf(file);
    const turned = await Work.openPdf(await Work.takePages(doc, [4, 1, 3, 2], { 1: 1, 2: 6, 3: -1, 4: -3 }));
    equal(turned.doc.getPages().map(function (page) { return [page.getWidth(), page.getRotation().angle]; }), [[104, 0], [101, 180], [103, 270], [102, 0]]);
    // The open file stayed as it was, so it can be used again.
    const again = await Work.openPdf(await Work.takePages(doc, [1, 2], { 2: 4 }));
    equal(again.doc.getPages().map(function (page) { return page.getRotation().angle; }), [90, 180]);
  });
  test("a page that is used twice can be turned and numbered on its own", async function () {
    const file = await makePdf([[101, 200], [102, 200], [103, 200]], function (doc, Lib) {
      const kids = doc.catalog.Pages().lookup(Lib.PDFName.of("Kids"));
      kids.push(kids.get(1)); // page 4 is page 2 once more
      doc.catalog.Pages().set(Lib.PDFName.of("Count"), Lib.PDFNumber.of(4));
    });
    const { doc, pages, notes } = await Work.openPdf(file);
    equal([pages.map(function (page) { return page.width; }), notes, new Set(doc.getPages()).size], [[101, 102, 103, 102], [], 4]);
    const turned = await Work.openPdf(await Work.takePages(doc, [1, 2, 3, 4], { 2: 1 }));
    equal(turned.doc.getPages().map(function (page) { return page.getRotation().angle; }), [0, 90, 0, 0]);
  });
  test("selected pages move together, and the others keep their order", function () {
    const move = function (selected, place) { return App.movePages([1, 2, 3, 4, 5, 6], new Set(selected), place).join(""); };
    equal([move([3], 0), move([3], 3), move([5, 2], 3), move([1, 2], 99), move([6], -4), move([2, 3], 1)],
      ["312456", "124356", "134256", "345612", "612345", "123456"]);
  });
  test("the place of selected pages is found, and whether they are side by side", function () {
    const where = function (selected) { return App.findSelected([4, 1, 3, 2], new Set(selected)); };
    equal([where([]), where([1, 3]), where([4, 3])],
      [null, { first: 1, last: 2, together: true }, { first: 0, last: 2, together: false }]);
  });
  test("a sheet fits in its cell, upright and on its side", function () {
    equal(App.fitSheet({ width: 100, height: 200 }, 2), { upright: [1, 1], sideways: [1, 0.25], scale: 0.5 });
    equal(App.fitSheet({ width: 200, height: 100 }, 1), { upright: [1, 0.5], sideways: [0.5, 1], scale: 1 });
  });

  group("Pictures of pages");

  // Draws a page of a PDF, and says how dark some places are, given from 0 to 1: "#" is dark and "." is light. Some browsers
  // change pixels a little, so exact values say nothing.
  async function lookAt(file, number, places, password, app = window) {
    const pictures = await app.PdfPictures.openPictures(new app.Blob([file]), password);
    try {
      const canvas = await pictures.draw(number, 100);
      const pen = canvas.getContext("2d");
      const seen = places.map(function ([x, y]) {
        const [red, green, blue] = pen.getImageData(Math.floor(x * canvas.width), Math.floor(y * canvas.height), 1, 1).data;
        return red + green + blue < 380 ? "#" : ".";
      }).join("");
      return [pictures.count, canvas.width + "x" + canvas.height, seen];
    } finally { pictures.close(); }
  }
  const CORNERS = [[0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]];

  test("a page is drawn the way it's seen in the PDF", async function () {
    const file = await makePdf([[100, 200], [100, 200]], function (doc, Lib) {
      doc.getPage(1).drawRectangle({ x: 0, y: 150, width: 50, height: 50, color: Lib.rgb(0, 0, 0) }); // at the top left
      doc.getPage(1).setRotation(Lib.degrees(90));
    });
    equal([await lookAt(file, 1, CORNERS), await lookAt(file, 2, CORNERS)], [[2, "50x100", "...."], [2, "100x50", ".#.."]]);
  });
  test("scanned pages are drawn too, in the three ways that scanners pack them", async function () {
    // The left half of each is black.
    const scans = {
      CCITTFaxDecode: "JqC////////gAgAg",
      JBIG2Decode: "AAAAADAAAQAAABMAAAAgAAAAEAAAAAAAAAAAAQAAAAAAASYAAQAAACcAAAAgAAAAEAAAAAAAAAAAAAAD//3/Av7+/v8hK6YxJzYQP/9//6w=",
      JPXDecode: "/0//UQApAAAAAAAgAAAAEAAAAAAAAAAAAAAAIAAAABAAAAAAAAAAAAABBwEB/1IADAAAAAEABAQEAAH/XAAQQEBISFBISFBISFBISFD/ZAAlAAFDcmVhdGVkIGJ5IE9wZW5KUEVHIHZlcnNpb24gMi41LjT/kAAKAAAAAAA7AAH/k9+AGAbizcfaBgAJg7vPwBgOCz0K7KnPwCghbga+x6CPgSI/x9oMADXyOxf/f//Z",
    };
    // In the real page, because its security rule must allow the parts that read them.
    const app = await openApp("#pages");
    app.frameElement.scrollIntoView();
    try {
      for (const filter in scans) {
        equal([filter, ...await lookAt(await makeScan(filter, scans[filter]), 1, CORNERS, "", app)], [filter, 1, "100x50", "#.#."]);
      }
    } finally { closeApp(app); }
  });
  function makeScan(filter, data) {
    return makePdf([[200, 100]], function (doc, Lib) {
      const bytes = Uint8Array.from(atob(data), function (letter) { return letter.charCodeAt(0); });
      const image = doc.context.stream(bytes, {
        Type: "XObject", Subtype: "Image", Width: 32, Height: 16, ColorSpace: "DeviceGray", BitsPerComponent: filter === "JPXDecode" ? 8 : 1,
        Filter: filter, ...(filter === "CCITTFaxDecode" ? { DecodeParms: { K: -1, Columns: 32, Rows: 16 } } : {}),
      });
      const page = doc.getPage(0).node;
      page.set(Lib.PDFName.of("Resources"), doc.context.obj({ XObject: { Im: doc.context.register(image) } }));
      page.set(Lib.PDFName.of("Contents"), doc.context.register(doc.context.stream("200 0 0 100 0 0 cm /Im Do")));
    });
  }
  test("a locked PDF needs its password here too, and other files are refused", async function () {
    const locked = await sample("locked.pdf");
    equal((await lookAt(locked, 6, [], "abc"))[0], 6);
    const open = function (file, password) { return window.PdfPictures.openPictures(new Blob([file]), password); };
    for (const [file, password] of [[locked, ""], ["not a pdf", ""]]) {
      equal(await open(file, password).then(function () { return "opened"; }, function () { return "refused"; }), "refused");
    }
  });

  test("symbols that aren't in the PDF are drawn, and text that can't be is noticed", async function () {
    // A black square of ZapfDingbats, and Japanese in a font that the PDF only names.
    const write = function (font, text) {
      return makePdf([[100, 100]], function (doc, Lib) {
        const page = doc.getPage(0).node;
        page.set(Lib.PDFName.of("Resources"), doc.context.obj({ Font: { F: font(doc) } }));
        page.set(Lib.PDFName.of("Contents"), doc.context.register(doc.context.stream("BT /F 100 Tf 10 20 Td " + text + " Tj ET")));
      });
    };
    const symbols = await write(function () { return { Type: "Font", Subtype: "Type1", BaseFont: "ZapfDingbats" }; }, "(n)");
    const japanese = await write(function (doc) {
      const info = { Registry: window.PDFLib.PDFString.of("Adobe"), Ordering: window.PDFLib.PDFString.of("Japan1"), Supplement: 2 };
      const own = doc.context.register(doc.context.obj({ Type: "Font", Subtype: "CIDFontType0", BaseFont: "HeiseiMin-W3", CIDSystemInfo: info }));
      return { Type: "Font", Subtype: "Type0", BaseFont: "HeiseiMin-W3", Encoding: "UniJIS-UCS2-H", DescendantFonts: [own] };
    }, "<65E5>");
    const seen = [];
    for (const file of [symbols, japanese]) {
      const pictures = await window.PdfPictures.openPictures(new Blob([file]));
      const canvas = await pictures.draw(1, 100);
      // The middle of the square, and a corner. Squares from the fonts of a device are smaller.
      const isDark = [[45, 50], [78, 16]].every(function ([x, y]) { return canvas.getContext("2d").getImageData(x, y, 1, 1).data[0] < 128; });
      seen.push([isDark, pictures.lacksText()]);
      pictures.close();
    }
    equal(seen, [[true, false], [false, true]]);
  });
  test("text in form fields is drawn, also when the program that filled them in didn't do it", async function () {
    const file = await makePdf([[100, 100]], function (doc, Lib) {
      const text = Lib.PDFString.of, page = doc.getPage(0).node;
      const field = function (name, y, more) {
        return doc.context.register(doc.context.obj({
          Type: "Annot", Subtype: "Widget", FT: "Tx", T: text(name), F: 4, Rect: [0, y, 100, y + 40], DA: text("/Helv 60 Tf 0 g"), ...more,
        }));
      };
      const fields = [field("filled", 50, { V: text("MMMMMM") }), field("empty", 0, {})];
      const font = doc.context.obj({ Helv: { Type: "Font", Subtype: "Type1", BaseFont: "Helvetica" } });
      page.set(Lib.PDFName.of("Annots"), doc.context.obj(fields));
      doc.catalog.set(Lib.PDFName.of("AcroForm"), doc.context.obj({ Fields: fields, DR: { Font: font } }));
    });
    const pictures = await window.PdfPictures.openPictures(new Blob([file]));
    const canvas = await pictures.draw(1, 100);
    pictures.close();
    const isDark = function (y) {
      const { data } = canvas.getContext("2d").getImageData(0, y, 100, 50);
      return data.some(function (value, i) { return i % 4 === 0 && value < 100; });
    };
    equal([isDark(0), isDark(50)], [true, false]);
  });
  test("drawing goes on in a tab in the background, also when it gets there in the middle", async function () {
    const file = await makePdf([[100, 100]], function (doc, Lib) {
      doc.getPage(0).drawRectangle({ x: 0, y: 0, width: 100, height: 100, color: Lib.rgb(0, 0, 0) });
    });
    const frame = window.requestAnimationFrame;
    const hide = function (hidden) { Object.defineProperty(document, "hidden", { value: hidden, configurable: true }); };
    let asked = 0;
    window.requestAnimationFrame = function () { return ++asked; }; // such a tab gets no frames
    try {
      hide(true);
      equal([(await lookAt(file, 1, CORNERS))[2], asked], ["####", 0]);
      hide(false);
      const drawing = lookAt(file, 1, CORNERS);
      await until("the wait for a frame", function () { return asked; });
      hide(true);
      document.dispatchEvent(new Event("visibilitychange"));
      equal((await drawing)[2], "####");
    } finally {
      window.requestAnimationFrame = frame;
      delete document.hidden;
    }
  });
  // A page with one image: stripes of one pixel. When the image is made smaller, they become gray.
  const STRIPES = [2400, 700];
  function makeStripes() {
    const [width, height] = STRIPES;
    return makePdf([STRIPES], function (doc, Lib) {
      const image = doc.context.stream(new Uint8Array(width * height).map(function (_, i) { return i % 2 * 255; }), {
        Type: "XObject", Subtype: "Image", Width: width, Height: height, ColorSpace: "DeviceGray", BitsPerComponent: 8,
      });
      const page = doc.getPage(0).node;
      page.set(Lib.PDFName.of("Resources"), doc.context.obj({ XObject: { Im: doc.context.register(image) } }));
      page.set(Lib.PDFName.of("Contents"), doc.context.register(doc.context.stream(width + " 0 0 " + height + " 0 0 cm /Im Do")));
    });
  }
  // Are there still light and dark stripes in the middle?
  function isSharp(canvas) {
    const { data } = canvas.getContext("2d").getImageData(canvas.width / 2, canvas.height / 2, 40, 1);
    const reds = data.filter(function (_, i) { return i % 4 === 0; });
    return Math.max(...reds) - Math.min(...reds) > 150;
  }
  test("a large image on a page is only as sharp as asked for", async function () {
    const file = await makeStripes();
    const seen = [];
    for (const mostPixels of [undefined, 4e6]) {
      const pictures = await window.PdfPictures.openPictures(new Blob([file]), "", mostPixels);
      seen.push(isSharp(await pictures.draw(1, function (shape) { return shape.width; })));
      pictures.close();
    }
    equal(seen, [false, true]);
  });

  group("Hidden data in Merge and Split");

  // Makes a PDF with two pages, and photo.jpg on the first one in two ways: as it is, and packed
  // once more. Programs left data on both pages, on the photo and in an object nobody uses.
  async function makeTalkative() {
    const photo = new Uint8Array(await sample("photo.jpg"));
    const twice = await packed(photo, CompressionStream);
    return makePdf([[100, 100], [100, 100]], function (doc, Lib) {
      const context = doc.context, name = Lib.PDFName.of, text = Lib.PDFString.of;
      const details = function (secret) { return context.register(context.stream("<x>" + secret + "</x>", { Type: "Metadata", Subtype: "XML" })); };
      const picture = { Type: "XObject", Subtype: "Image", Width: 32, Height: 24, ColorSpace: "DeviceRGB", BitsPerComponent: 8, Metadata: details("SecretEditor") };
      const images = {
        Im1: context.register(context.stream(photo, { ...picture, Filter: "DCTDecode" })),
        Im2: context.register(context.stream(twice, { ...picture, Filter: ["FlateDecode", "DCTDecode"], DecodeParms: [null, { ColorTransform: 1 }] })),
        Metadata: context.register(context.stream(photo, { ...picture, Filter: "DCTDecode" })), // only a name
      };
      doc.getPages().forEach(function (page, i) {
        page.node.set(name("Metadata"), details("SecretPage" + i));
        page.node.set(name("LastModified"), text("D:20200101SecretDate" + i));
        page.node.set(name("PieceInfo"), context.obj({ SecretProgram: { LastModified: text("D:2020"), Private: details("SecretDrawing" + i) } }));
        page.node.set(name("Resources"), context.obj({ XObject: images }));
        page.node.set(name("Contents"), context.register(context.stream(i ? "" : "/Im1 Do /Im2 Do /Metadata Do")));
      });
      context.register(context.obj({ Author: text("SecretUnused") }));
    });
  }
  // The part of a JPG that is the picture: from the first scan on, without what comes after it.
  function pictureIn(bytes) {
    const start = bytes.findIndex(function (byte, i) { return byte === 0xff && bytes[i + 1] === 0xda; });
    const end = bytes.findIndex(function (byte, i) { return i > start && byte === 0xff && bytes[i + 1] === 0xd9; });
    return Array.from(bytes.subarray(start, end + 2));
  }

  test("what programs left on pages and in photos is gone, and the photos stay", async function () {
    const file = await makeTalkative();
    const secrets = function (doc) { return Array.from(new Set(everythingIn(doc).match(/Secret[A-Za-z]+\d?/g))).sort(); };
    equal(secrets((await Work.openPdf(file)).doc).length, 12);
    const photo = pictureIn(new Uint8Array(await sample("photo.jpg")));
    for (const { doc, get } of [await join(file, file), await take(file, [1])]) {
      equal([secrets(doc), everythingIn(doc).includes("PieceInfo"), everythingIn(doc).includes("LastModified")], [[], false, false]);
      const images = get(doc.getPage(0).node.Resources(), "XObject");
      for (const name of ["Im1", "Im2", "Metadata"]) {
        const image = get(images, name);
        const bytes = image.getContents();
        equal([String(get(image.dict, "Filter")), pictureIn(bytes), bytes.length - bytes.lastIndexOf(0xd9)], ["/DCTDecode", photo, 1]);
      }
      equal(String(get(get(images, "Im2").dict, "DecodeParms")).replace(/\s+/g, " "), "<< /ColorTransform 1 >>");
    }
  });
  test("a file that is attached to a page is gone, and a picture with the same name stays", async function () {
    const file = await makePdf([[100, 100]], function (doc, Lib) {
      const context = doc.context, page = doc.getPage(0).node;
      const attached = context.register(context.stream("the-invoice", { Type: "EmbeddedFile" }));
      const image = context.register(context.stream("the-image", { Type: "XObject", Subtype: "Image", Width: 1, Height: 1, ColorSpace: "DeviceGray", BitsPerComponent: 8 }));
      page.set(Lib.PDFName.of("AF"), context.obj([context.register(context.obj({ Type: "Filespec", F: Lib.PDFString.of("invoice.xml"), EF: { F: attached } }))]));
      page.set(Lib.PDFName.of("Resources"), context.obj({ XObject: { AF: image } }));
      page.set(Lib.PDFName.of("Contents"), context.register(context.stream("/AF Do")));
    });
    for (const { doc } of [await join(file, file), await take(file, [1])]) {
      equal(["the-invoice", "invoice.xml", "the-image"].map(function (text) { return everythingIn(doc).includes(text); }), [false, false, true]);
    }
  });
  test("a photo without hidden data isn't touched, and other data isn't taken for a photo", async function () {
    const clean = window.ImageWork.cleanJpg;
    const photo = new Uint8Array(await sample("photo.jpg"));
    const once = clean(photo);
    equal([once.length < photo.length, clean(once) === once], [true, true]);
    const cut = once.subarray(0, once.length - 20);
    const text = new TextEncoder().encode("not a photo");
    equal([clean(cut) === cut, clean(text) === text, clean(new Uint8Array(0)).length], [true, true, 0]);
    // The colors depend on these: the profile, and how the numbers are stored.
    const inside = new TextDecoder("latin1").decode(once);
    equal(["JFIF", "ICC_PROFILE"].map(function (part) { return inside.includes(part); }), [true, true]);
  });

  group("Details of a PDF");

  const Details = window.PdfDetails;
  const NO_FIELDS = { title: "", author: "", subject: "", keywords: "", creator: "", producer: "", created: "", changed: "" };
  const EVERYTHING = ["extra", "comments", "photos", "programs", "files"];

  // An XMP list as programs write it. "inside" goes into its only description.
  function xmpWith(inside) {
    const at = "http:" + "//"; // the addresses are only names, nothing is loaded from them
    return '<?xpacket begin="\ufeff" id="x"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="' + at + 'www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:dc="' + at + 'purl.org/dc/elements/1.1/" xmlns:xmp="' + at + 'ns.adobe.com/xap/1.0/"' +
      ' xmlns:pdf="' + at + 'ns.adobe.com/pdf/1.3/" xmlns:pdfaid="' + at + 'www.aiim.org/pdfa/ns/id/" xmlns:e="' + at + 'ns.adobe.com/e#" ' +
      inside + '</rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';
  }
  // Makes a PDF with details in both lists, and with everything else that can be found.
  async function makeDetailed() {
    const photo = new Uint8Array(await sample("photo.jpg"));
    return makePdf([[100, 100], [100, 100]], function (doc, Lib) {
      const context = doc.context, name = Lib.PDFName.of, text = Lib.PDFString.of;
      const [first, second] = doc.getPages();
      const info = {
        Title: "SecretTitle", Author: "SecretAuthor", Keywords: "one; two", CreationDate: "D:20240311140533+02'00'",
        ModDate: "Tuesday, SecretDay", Company: "SecretCompany", SourceModified: "D:20240311120000",
      };
      const list = context.obj({ Trapped: "False" });
      for (const key in info) list.set(name(key), text(info[key]));
      context.trailerInfo.Info = context.register(list);
      const xmp = xmpWith('xmp:CreatorTool="SecretWriter" pdfaid:part="2">' +
        "<dc:title><rdf:Alt><rdf:li>SecretTitle</rdf:li></rdf:Alt></dc:title><dc:creator><rdf:Seq><rdf:li>SecretOther</rdf:li></rdf:Seq></dc:creator>" +
        "<dc:subject><rdf:Bag><rdf:li>one</rdf:li><rdf:li>two</rdf:li></rdf:Bag></dc:subject><xmp:CreateDate>2024-03-11T12:05:33Z</xmp:CreateDate>" +
        '<e:History><rdf:Seq><rdf:li e:action="saved" e:when="2024-03-10T10:00:00Z"/><rdf:li rdf:parseType="Resource"><e:agent>SecretAgent</e:agent></rdf:li></rdf:Seq></e:History>');
      const metadata = { Type: "Metadata", Subtype: "XML" };
      doc.catalog.set(name("Metadata"), context.register(context.stream(new TextEncoder().encode(xmp), metadata)));

      const file = function (title, data) {
        const holder = context.register(context.stream(data, { Type: "EmbeddedFile", Params: { Size: data.length } }));
        return context.register(context.obj({ Type: "Filespec", F: text(title), EF: { F: holder } }));
      };
      const invoice = file("SecretInvoice.xml", "SecretInvoiceData"), clip = file("SecretClip.txt", "SecretClipData");
      doc.catalog.set(name("Names"), context.obj({ EmbeddedFiles: { Kids: [{ Names: [text("a"), invoice] }] } }));
      doc.catalog.set(name("AF"), context.obj([invoice]));
      const comment = { Type: "Annot", Subtype: "Text", Rect: [0, 0, 9, 9], T: text("SecretSara") };
      const paperClip = context.register(context.obj({ ...comment, Subtype: "FileAttachment", FS: clip, Contents: text("SecretClip") }));
      first.node.set(name("Annots"), context.obj([
        { ...comment, Contents: text("check this") }, { ...comment, T: text("SecretOmar"), StateModel: text("Review"), Contents: text("Accepted by SecretOmar") },
        { Type: "Annot", Subtype: "Widget", FT: "Tx", T: text("fieldname"), Rect: [0, 0, 9, 9] }, paperClip,
      ]));
      // Accessibility tags mention the paper clip too.
      doc.catalog.set(name("StructTreeRoot"), context.obj({ Type: "StructTreeRoot", K: { S: "Annot", K: { Type: "OBJR", Obj: paperClip } } }));
      doc.catalog.set(name("PageLabels"), context.obj({ Nums: [0, { S: "r" }] }));
      const image = context.register(context.stream(photo, { Type: "XObject", Subtype: "Image", Width: 32, Height: 24, ColorSpace: "DeviceRGB", BitsPerComponent: 8, Filter: "DCTDecode" }));
      second.node.set(name("Resources"), context.obj({ XObject: { Im: image } }));
      second.node.set(name("PieceInfo"), context.obj({ InDesign: { Private: text("SecretDrawing") } }));
      context.register(context.obj({ Author: text("SecretOldVersion") })); // nothing uses it
    });
  }
  async function readAll(bytes) { return Details.readDetails((await Work.openPdf(bytes)).doc); }
  async function change(bytes, fields, remove = [], password) {
    const now = Details.readDetails((await Work.openPdf(bytes, password)).doc);
    const same = Object.fromEntries(Object.entries(now.fields).map(function ([key, field]) { return [key, field.value]; }));
    return Details.changeDetails(bytes, password, { fields: { ...same, ...fields }, remove }, function () {});
  }

  test("dates are read in every way that programs write them, and written back", function () {
    const read = function (text) {
      const date = Details.readDate(text);
      return date && date.time + date.zone;
    };
    equal([
      "D:20240312093000+02'00'", "D:20240312093000+02'00", "D:20240312093000Z", "D:20240312093000Z00'00'", "D:20240312", "20240312093000-0530",
      "2024-03-12T09:30:00.123+02:00", "2024-03-12T09:30Z", "2024-03", "Tue Mar 12 2024", "D:20240230", "",
    ].map(read), [
      "2024-03-12T09:30:00+02:00", "2024-03-12T09:30:00+02:00", "2024-03-12T09:30:00+00:00", "2024-03-12T09:30:00+00:00", "2024-03-12T00:00:00", "2024-03-12T09:30:00-05:30",
      "2024-03-12T09:30:00+02:00", "2024-03-12T09:30:00+00:00", "2024-03-01T00:00:00", null, null, null,
    ]);
    equal([Details.writeDate({ time: "2024-03-12T09:30:00", zone: "-05:30" }), Details.writeDate({ time: "2024-03-12T09:30:00", zone: "" })],
      ["D:20240312093000-05'30'", "D:20240312093000"]);
  });
  test("everything a PDF says about itself is found, in both lists", async function () {
    const details = await readAll(await makeDetailed());
    const field = function (value, other = "") { return { value, other }; };
    equal(details.fields, {
      title: field("SecretTitle"), author: field("SecretAuthor", "SecretOther"), subject: field(""), keywords: field("one; two"),
      creator: field("SecretWriter"), producer: field(""), created: field("2024-03-11T14:05:33+02:00"), changed: field("Tuesday, SecretDay"),
    });
    equal(details.extra, [["Company", "SecretCompany"], ["SourceModified", "2024-03-11 12:00:00"]]);
    equal([details.xmp, details.marks], [[["History", "saved, 2024-03-10 10:00:00, SecretAgent"]], ["archive"]]);
    equal([details.comments, details.programs], [["SecretSara", "SecretOmar"], ["InDesign"]]);
    equal(details.files, [{ name: "SecretInvoice.xml", size: 17 }, { name: "SecretClip.txt", size: 14 }]);
    equal([details.photos.length, details.photos[0].camera], [1, "SecretCamera"]);
  });
  test("a PDF without details has none", async function () {
    const nothing = { value: "", other: "" };
    equal(await readAll(await makePdf([[9, 9]])), {
      fields: Object.fromEntries(Object.keys(NO_FIELDS).map(function (key) { return [key, nothing]; })),
      extra: [], xmp: null, marks: [], photos: [], programs: null, comments: [], files: [],
    });
  });
  test("the two lists can write the same keywords in different ways", async function () {
    const other = async function (keywords, list) {
      const xmp = xmpWith("><pdf:Keywords>" + list + "</pdf:Keywords>");
      return (await readAll(await makePdf([[9, 9]], function (doc, Lib) {
        doc.context.trailerInfo.Info = doc.context.register(doc.context.obj({ Keywords: Lib.PDFHexString.fromText(keywords) }));
        doc.catalog.set(Lib.PDFName.of("Metadata"), doc.context.register(doc.context.stream(new TextEncoder().encode(xmp), { Type: "Metadata", Subtype: "XML" })));
      }))).fields.keywords.other;
    };
    equal([await other("one; two", "one, two"), await other("عقد، شقة", "عقد, شقة"), await other("one", "two")], ["", "", "two"]);
  });
  test("details that are only in XMP are kept, and a broken XMP does no harm", async function () {
    const withXmp = function (bytes) {
      return makePdf([[9, 9]], function (doc, Lib) {
        doc.catalog.set(Lib.PDFName.of("Metadata"), doc.context.register(doc.context.stream(bytes, { Type: "Metadata", Subtype: "XML" })));
      });
    };
    const xmp = xmpWith("><dc:title><rdf:Alt><rdf:li>عقد &amp; more</rdf:li></rdf:Alt></dc:title><xmp:ModifyDate>2024-03-12T09:30:00+02:00</xmp:ModifyDate>");
    const wide = new Uint8Array(Uint16Array.from("\ufeff" + xmp, function (letter) { return letter.charCodeAt(0); }).buffer);
    for (const bytes of [new TextEncoder().encode(xmp), wide]) {
      const after = await readAll(await change(await withXmp(bytes), { author: "me" }));
      equal([after.fields.title.value, after.fields.author.value, after.fields.changed.value, after.xmp],
        ["عقد & more", "me", "2024-03-12T09:30:00+02:00", null]);
    }
    const broken = await withXmp("<x:xmpmeta <<<");
    equal([(await readAll(broken)).xmp, (await readAll(await change(broken, {}))).xmp], [[], null]);
  });
  test("one detail can be changed, and the rest stays as it was", async function () {
    const before = await makeDetailed();
    const bytes = await change(before, { title: "عنوان جديد", created: "2025-01-02T03:04:05+02:00" });
    const [old, now] = [await readAll(before), await readAll(bytes)];
    equal([now.fields.title.value, now.fields.created.value], ["عنوان جديد", "2025-01-02T03:04:05+02:00"]);
    // The second list is gone, so nothing says something else anymore.
    equal([now.xmp, now.marks, now.fields.author], [null, [], { value: "SecretAuthor", other: "" }]);
    equal([now.fields.changed.value, now.fields.creator.value], ["Tuesday, SecretDay", "SecretWriter"]);
    for (const what of EVERYTHING) equal(now[what], old[what]);
  });
  test("removing everything leaves nothing, not even in unused parts of the file", async function () {
    const before = await makeDetailed();
    equal(everythingIn((await Work.openPdf(before)).doc).includes("SecretOldVersion"), true);
    const { doc, pages } = await Work.openPdf(await change(before, NO_FIELDS, EVERYTHING));
    equal(everythingIn(doc).match(/Secret[A-Za-z]*/g), null);
    equal([doc.context.trailerInfo.Info === undefined, pages.length], [true, 2]);
    // What isn't about a person is still there.
    const name = window.PDFLib.PDFName.of;
    const items = doc.getPage(0).node.Annots();
    equal(["StructTreeRoot", "PageLabels"].map(function (key) { return doc.catalog.has(name(key)); }), [true, true]);
    equal([items.size(), items.lookup(0).lookup(name("Contents")).decodeText(), items.lookup(2).lookup(name("T")).decodeText()], [3, "check this", "fieldname"]);
  });
  test("each kind can be removed by itself", async function () {
    const before = await makeDetailed();
    for (const what of EVERYTHING) {
      const now = await readAll(await change(before, {}, [what]));
      equal([what, ...EVERYTHING.filter(function (other) { return !now[other] || !now[other].length; })], [what, what]);
    }
  });
  test("a signature becomes a picture, and the other fields can still be filled in", async function () {
    const { doc, notes } = await Work.openPdf(await change(await sample("signed.pdf"), {}));
    const item = doc.getPage(0).node.Annots().lookup(0), name = window.PDFLib.PDFName.of;
    equal([notes, String(item.lookup(name("Subtype"))), item.has(name("AP")), item.has(name("V"))], [[], "/Stamp", true, false]);
    equal(doc.getForm().getFields().map(function (field) { return field.getName(); }), ["note"]);
  });
  test("a locked PDF needs its password, and the new one has none", async function () {
    const locked = await sample("locked.pdf");
    equal(await codeOf(change(locked, {})), "locked");
    const { pages, notes } = await Work.openPdf(await change(locked, { title: "open" }, [], "abc"));
    equal([pages.length, notes], [6, []]);
  });
  test("a PDF that doesn't say what was wished isn't given out", async function () {
    const wish = { fields: { ...NO_FIELDS, title: " the spaces are lost " }, remove: [] };
    equal(await codeOf(Details.changeDetails(await makePdf([[9, 9]]), "", wish, function () {})), "notClean");
  });

  test("the title and other details of a locked PDF can be read, however it was locked", async function () {
    // The list of objects in this file isn't encrypted, and neither is the longer list of details. They say so in different ways.
    const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Word"/></rdf:RDF></x:xmpmeta>';
    for (const [way, more] of [["whole", {}], ["stream", { Filter: ["Crypt"], DecodeParms: [{ Name: "Identity" }] }]]) {
      const file = await makePdf([[100, 100]], function (doc, Lib) {
        const name = Lib.PDFName.of;
        doc.setTitle("Secret title");
        doc.encrypt({ userPassword: "caf\u00e9" });
        if (way === "whole") doc.context.lookup(doc.context.trailerInfo.Encrypt).set(name("EncryptMetadata"), Lib.PDFBool.False);
        const list = doc.context.register(doc.context.stream(xmp, { Type: "Metadata", Subtype: "XML", ...more })), { getEncryptFn } = doc.context.security;
        doc.catalog.set(name("Metadata"), list);
        doc.context.security.getEncryptFn = function (number, second) { return number === list.objectNumber ? function (bytes) { return bytes; } : getEncryptFn.call(this, number, second); };
      });
      // The same password, typed in another way.
      const { doc, password } = await Work.openPdf(file, "\u2066cafe\u0301\u2069"), { fields } = window.PdfDetails.readDetails(doc);
      equal([way, fields.title.value, fields.creator.value, password], [way, "Secret title", "Word", "caf\u00e9"]);
    }
  });

  group("The pages to keep");

  const readFor24 = function (typed) { return App.shared.readPages(typed, 24); };
  const short = function (ranges) { return ranges.map(function (r) { return r.from + "-" + r.to; }).join(" "); };

  test("pages and ranges are read in the order they were typed", function () {
    equal(readFor24("8-10, 5, 1-3"), { ranges: [{ from: 8, to: 10 }, { from: 5, to: 5 }, { from: 1, to: 3 }], wrong: null });
  });
  test("spaces, other dashes, Arabic digits and Arabic commas are fine too", function () {
    const same = ["1-3,5", " 1 - 3 , 5, ", "1\u20133 5", "1-3; 5", "\u0661-\u0663\u060c \u0665", "\u06f1-\u06f3\u061b\u06f5"];
    equal(same.map(function (typed) { return short(readFor24(typed).ranges) + " " + readFor24(typed).wrong; }), Array(6).fill("1-3 5-5 null"));
  });
  test("a range without an end goes to the last page", function () { equal(short(readFor24("20-").ranges), "20-24"); });
  test("nothing typed is not a mistake yet", function () { equal(readFor24(" , "), { ranges: [], wrong: null }); });
  test("mistakes are named, and the rest is still read", function () {
    equal(["2, 30", "0", "10-8, 2", "2, x", "-3", "1-2-3"].map(function (typed) {
      const { ranges, wrong } = readFor24(typed);
      return [short(ranges), wrong[0], Object.values(wrong[1]).join()];
    }), [
      ["2-2", "errorNoPage", "30,24"], ["", "errorNoPage", "0,24"], ["2-2", "errorBackwards", "10-8,8-10"],
      ["2-2", "errorPages", "x"], ["", "errorPages", "-3"], ["", "errorPages", "1-2-3"],
    ]);
  });
  test("in one PDF, a page typed twice is there once", function () {
    equal(["1-5, 4-8", "5, 3-7", "2, 2", "1-3, 4"].map(function (typed) { return short(App.shared.withoutRepeats(readFor24(typed).ranges)); }),
      ["1-5 6-8", "5-5 3-4 6-7", "2-2", "1-3 4-4"]);
  });
  test("files are named after the PDF and its pages", function () {
    const name = function (typed) { return App.nameForPages("a", readFor24(typed).ranges); };
    equal([name("1-3, 5"), name("5"), name("1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18")],
      ["a-pages-1-3_5.pdf", "a-page-5.pdf", "a-pages.pdf"]);
    equal(App.nameInZip("a", readFor24("5").ranges, 1, 12), "02-a-page-5.pdf");
    const base = App.shared.baseName;
    equal([base("my/file: 1.PDF"), base(".pdf", "split"), base("عقد.pdf"), base("IMG_1.jpeg")], ["my_file_ 1", "split", "عقد", "IMG_1"]);
  });

  group("Reading images");

  const Images = window.ImageWork;

  async function openSample(name) { return Images.openImage(new Uint8Array(await sample(name))); }
  async function packed(bytes, Stream) {
    const stream = new Blob([bytes]).stream().pipeThrough(new Stream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  // Makes a PNG from its pixels, given as rows of bytes. "more" is for other chunks: { tRNS: [0] }.
  async function makePng(width, depth, type, rows, more) {
    const four = function (n) { return [n >> 24 & 255, n >> 16 & 255, n >> 8 & 255, n & 255]; };
    const chunk = function (name, data) {
      return [...four(data.length), ...new TextEncoder().encode(name), ...data, 0, 0, 0, 0]; // nobody checks the sum here
    };
    const raw = new Uint8Array(rows.flatMap(function (row) { return [0, ...row]; }));
    return new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 13, 10, 0x1a, 10, ...chunk("IHDR", [...four(width), ...four(rows.length), depth, type, 0, 0, 0]),
      ...Object.entries(more || {}).flatMap(function (pair) { return chunk(...pair); }),
      ...chunk("IDAT", await packed(raw, CompressionStream)), ...chunk("IEND", []),
    ]);
  }
  // The pixels of an image that is ready for a PDF, as rows of bytes.
  async function pixelsOf(image) {
    const step = image.color === "Gray" || image.palette ? 1 : 3;
    const full = image.width * step + 1;
    const rows = Images.unfilter(await packed(image.data, DecompressionStream), full - 1, step);
    return Array.from({ length: image.height }, function (_, y) { return Array.from(rows.subarray(y * full + 1, (y + 1) * full)); });
  }

  test("a photo keeps its picture, colors and orientation, but nothing hidden around it", async function () {
    const image = await openSample("photo.jpg");
    equal([image.width, image.height, image.turns, image.mirrored, image.color], [32, 24, 1, false, "RGB"]);
    equal(new TextDecoder().decode(image.profile.subarray(16, 19)), "RGB");
    const before = new TextDecoder("latin1").decode(await sample("photo.jpg"));
    const after = new TextDecoder("latin1").decode(await image.data.arrayBuffer());
    const hidden = ["Exif", "SecretCamera", "SecretComment", "SecretVideo", "JFIF"];
    equal(hidden.filter(function (text) { return before.includes(text); }), hidden);
    equal(hidden.filter(function (text) { return after.includes(text); }), []);
  });
  test("a photo that was cut short is noticed", async function () {
    const bytes = new Uint8Array(await sample("photo.jpg"));
    const end = bytes.lastIndexOf(0xd9) - 1;
    equal([(await openSample("photo.jpg")).incomplete, (await Images.openImage(bytes.slice(0, end - 20))).incomplete], [false, true]);
  });
  test("a simple PNG goes in as it is", async function () {
    const rows = [[1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]];
    const image = await Images.openImage(await makePng(2, 8, 2, rows));
    equal([image.color, image.bits, await pixelsOf(image)], ["RGB", 8, rows]);
    const few = await Images.openImage(await makePng(2, 1, 3, [[0b01000000]], { PLTE: [0, 0, 0, 255, 0, 0] }));
    equal([few.bits, Array.from(few.palette)], [1, [0, 0, 0, 255, 0, 0]]);
  });
  test("alpha that isn't used is dropped, and 16 bits become 8", async function () {
    const image = await Images.openImage(await makePng(2, 8, 6, [[1, 2, 3, 255, 4, 5, 6, 255]]));
    equal(await pixelsOf(image), [[1, 2, 3, 4, 5, 6]]);
    const deep = await Images.openImage(await makePng(2, 16, 0, [[1, 200, 2, 200]]));
    equal([deep.bits, await pixelsOf(deep)], [8, [[1, 2]]]);
  });
  test("see-through pixels are put on white, and what they hide is gone", async function () {
    const color = await Images.openImage(await makePng(3, 8, 6, [[10, 20, 30, 0, 10, 20, 30, 255, 0, 55, 255, 51]]));
    equal(await pixelsOf(color), [[255, 255, 255, 10, 20, 30, 204, 215, 255]]);
    const gray = await Images.openImage(await makePng(2, 8, 4, [[0, 51, 7, 255]]));
    equal(await pixelsOf(gray), [[204, 7]]);
    const palette = await Images.openImage(await makePng(4, 2, 3, [[0b00011011]], { PLTE: [9, 9, 9, 0, 0, 0, 5, 6, 7, 8, 8, 8], tRNS: [0, 51] }));
    equal([palette.palette, await pixelsOf(palette)], [undefined, [[255, 255, 255, 204, 204, 204, 5, 6, 7, 8, 8, 8]]]);
    const oneColor = await Images.openImage(await makePng(2, 8, 2, [[1, 2, 3, 1, 2, 4]], { tRNS: [0, 1, 0, 2, 0, 3] }));
    equal(await pixelsOf(oneColor), [[255, 255, 255, 1, 2, 4]]);
  });
  test("an interlaced PNG gives the right pixels", async function () {
    const wanted = Array.from({ length: 11 }, function (_, y) {
      return Array.from({ length: 9 }, function (_, x) { return [x * 20, y * 20, 100]; }).flat();
    });
    equal(await pixelsOf(await openSample("interlaced.png")), wanted);
  });
  test("other files are told apart, whatever their name says", async function () {
    const codeFor = async function (start) {
      const bytes = new Uint8Array(40);
      bytes.set(Array.from(start, function (letter) { return letter.charCodeAt(0); }));
      try { await Images.openImage(bytes); } catch (error) { return error.kind || error.code; }
    };
    const starts = ["RIFF1234WEBP", "\0\0\0\x18ftypheic", "\0\0\0\x18ftypavif", "GIF89a", "BM", "II*\0", "%PDF-1.7", "", "\xff\xd8\xff\xe0", "\x89PNG\r\n\x1a\n"];
    const codes = [];
    for (const start of starts) codes.push(await codeFor(start));
    equal(codes, ["WebP", "HEIC", "AVIF", "GIF", "BMP", "TIFF", "notImage", "notImage", "damaged", "damaged"]);
  });

  group("Details of a photo");

  const Photos = window.PhotoDetails;
  const AT = "http:" + "//ns."; // the addresses are only names, nothing is loaded from them

  const two = function (n) { return [n >> 8 & 255, n & 255]; };
  const four = function (n) { return [...two(n >>> 16), ...two(n)]; };
  const codes = function (text) { return Array.from(new TextEncoder().encode(text)); };
  // A segment of a JPG, and a chunk of a PNG. Nobody checks the sum here.
  function segment(marker, ...parts) { return [0xff, marker, ...two(parts.flat().length + 2), ...parts.flat()]; }
  function chunk(name, ...parts) { return [...four(parts.flat().length), ...codes(name), ...parts.flat(), 0, 0, 0, 0]; }

  // Exif data, from lists of entries: { tag: [type, count, bytes] }, or { tag: { ... } } for a list
  // below it. "next" is the list about the small copy.
  function exifWith(list, next) {
    const write = function (list, start, next) {
      const tags = Object.keys(list).map(Number);
      const after = [];
      const place = function () { return start + 6 + 12 * tags.length + after.length; };
      const lines = tags.flatMap(function (tag) {
        const value = list[tag];
        if (!Array.isArray(value)) {
          const at = place();
          after.push(...write(value, at));
          return [...two(tag), 0, 4, 0, 0, 0, 1, ...four(at)];
        }
        const [type, count, bytes] = value;
        if (bytes.length <= 4) return [...two(tag), 0, type, ...four(count), ...[...bytes, 0, 0, 0].slice(0, 4)];
        const at = place();
        after.push(...bytes);
        return [...two(tag), 0, type, ...four(count), ...four(at)];
      });
      const end = next ? place() : 0;
      return [...two(tags.length), ...lines, ...four(end), ...after, ...(next ? write(next, end) : [])];
    };
    return [0x4d, 0x4d, 0, 42, 0, 0, 0, 8, ...write(list, 8, next)];
  }
  const words = function (text) { return [2, text.length + 1, [...codes(text), 0]]; };
  const angle = function (...numbers) { return [5, 3, numbers.flatMap(function (n) { return [...four(n * 100), ...four(100)]; })]; };
  const PLACE = { 1: words("N"), 2: angle(30, 2, 39.84), 3: words("E"), 4: angle(31, 14, 8.52) };
  const CAMERA = {
    0x010e: words("SecretText"), 0x010f: words("Canon"), 0x0110: words("Canon SecretCamera"), 0x0112: [3, 1, [0, 6]], 0x013b: words("Sara SecretName"),
    0x8298: words("(c) Sara SecretName"), 0x8769: { 0x9003: words("2024:03:12 09:30:00"), 0xa431: words("0123") }, 0x8825: PLACE,
  };

  // photo.jpg without anything hidden, and a way to put more in it: right after its start, and after its end.
  async function plainJpg() { return window.ImageWork.cleanJpg(new Uint8Array(await sample("photo.jpg"))); }
  async function jpgWith(parts, after = []) {
    const plain = await plainJpg();
    return new Uint8Array([...plain.subarray(0, 2), ...parts.flat(), ...plain.subarray(2), ...after]);
  }
  const exifIn = function (...lists) { return segment(0xe1, codes("Exif\0\0"), exifWith(...lists)); };
  function xmpIn(inside) {
    return segment(0xe1, codes(AT + "adobe.com/xap/1.0/\0" + '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http:' + '//www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      "<rdf:Description " + inside + "</rdf:Description></rdf:RDF></x:xmpmeta>"));
  }
  async function clean(bytes) {
    const { bytes: made, ...rest } = await Photos.cleanPhoto(bytes);
    return { ...rest, made, text: new TextDecoder("latin1").decode(made) };
  }
  async function refusal(bytes) { try { await Photos.cleanPhoto(bytes); return "fine"; } catch (error) { return error.code; } }
  const NOTHING = { place: "", time: "", camera: "", name: "", text: "", wiped: false, copy: false, video: false };

  test("the camera's own data is found and removed, and the picture stays the same", async function () {
    const photo = await jpgWith([exifIn(CAMERA, { 0x0201: [4, 1, four(9)] }), segment(0xfe, codes("SecretComment"))], codes("....ftypmp42 SecretVideo"));
    const { facts, changed, text, made } = await clean(photo);
    equal(facts, {
      place: "30.04440, 31.23570", time: "2024-03-12 09:30:00", camera: "Canon SecretCamera (#0123)", name: "Sara SecretName", text: "SecretText. SecretComment",
      wiped: false, copy: true, video: true,
    });
    equal([changed, text.match(/Secret|Canon|2024/g)], [true, null]);
    equal(pictureIn(made), pictureIn(await plainJpg()));
    // Cleaning it again changes nothing, and the colors are still described.
    const again = await clean(made);
    equal([again.changed, again.facts, text.includes("ICC_PROFILE")], [false, NOTHING, true]);
  });
  test("what programs write is found too: XMP, IPTC, and names of people in the picture", async function () {
    const xmp = xmpIn('xmlns:e="' + AT + 'adobe.com/exif/1.0/" xmlns:d="http:' + '//purl.org/dc/elements/1.1/" xmlns:r="http:' + '//www.metadataworkinggroup.com/schemas/regions/" xmlns:t="' + AT +
      'adobe.com/tiff/1.0/" t:Model="FP4" e:GPSLatitude="33,52.128S" e:GPSLongitude="70,30W" e:DateTimeOriginal="2021-05-06T07:08:09+02:00">' +
      "<d:creator><rdf:Seq><rdf:li>Sara</rdf:li></rdf:Seq></d:creator><r:Regions><r:RegionList><rdf:Bag><rdf:li><rdf:Description r:Name='Omar'/></rdf:li><rdf:li><rdf:Description r:Name='Om'/></rdf:li></rdf:Bag></r:RegionList></r:Regions>");
    equal((await clean(await jpgWith([xmp]))).facts, { ...NOTHING, place: "-33.86880, -70.50000", time: "2021-05-06 07:08:09", camera: "FP4", name: "Sara, Omar, Om" });
    const entry = function (kind, text) { return [0x1c, 2, kind, ...two(codes(text).length), ...codes(text)]; };
    const iptc = [...entry(90, "القاهرة"), ...entry(55, "20200102"), ...entry(80, "Sara"), ...entry(120, "At home")];
    const photo = await jpgWith([segment(0xed, codes("Photoshop 3.0\0" + "8BIM"), [4, 4, 0, 0], four(iptc.length), iptc)]);
    equal((await clean(photo)).facts, { ...NOTHING, place: "القاهرة", time: "2020-01-02", name: "Sara", text: "At home" });
  });
  test("photos still show the right way up, and only that is kept", async function () {
    for (let number = 1; number <= 8; number++) {
      const photo = await jpgWith([exifIn({ ...CAMERA, 0x0112: [3, 1, [0, number]] })]);
      const { made, text } = await clean(photo);
      equal([(await Images.openImage(made)).turns, (await Images.openImage(made)).mirrored], [(await Images.openImage(photo)).turns, (await Images.openImage(photo)).mirrored]);
      const shown = await createImageBitmap(new Blob([made]));
      equal([number, shown.width, shown.height, text.includes("Exif")], number > 4 ? [number, 24, 32, true] : [number, 32, 24, number > 1]);
    }
    // Some programs write it in the second list.
    const other = await clean(await jpgWith([exifIn({ 0x8769: { 0x0112: [3, 1, [0, 8]] } })]));
    equal((await Images.openImage(other.made)).turns, 3);
  });
  test("a place that the phone wiped is told apart from no place", async function () {
    const wiped = { 1: [2, 2, [0, 0]], 2: [5, 3, new Array(24).fill(0)], 3: [2, 2, [0, 0]], 4: [5, 3, new Array(24).fill(0)] };
    equal((await clean(await jpgWith([exifIn({ 0x8825: wiped })]))).facts, { ...NOTHING, wiped: true });
    equal((await clean(await jpgWith([exifIn({ 0x0110: words("X") })]))).facts, { ...NOTHING, camera: "X" });
  });
  test("colors that only the camera's data describes are kept", async function () {
    const plain = await plainJpg();
    // Without its color profile, which would say it better.
    const start = new TextDecoder("latin1").decode(plain).indexOf("ICC_PROFILE") - 4;
    const bare = [...plain.subarray(2, start), ...plain.subarray(start + 2 + (plain[start + 2] << 8 | plain[start + 3]))];
    const photo = new Uint8Array([0xff, 0xd8, ...exifIn({ ...CAMERA, 0x8769: { 0xa001: [3, 1, [255, 255]], 0xa005: { 1: words("R03") } } }), ...bare]);
    const { text, made } = await clean(photo);
    equal([text.includes("R03"), text.includes("Secret"), (await clean(made)).changed], [true, false, false]);
  });
  test("a photo without anything hidden stays byte for byte the same", async function () {
    const plain = await plainJpg();
    const { changed, facts, made } = await clean(plain);
    equal([changed, facts, Array.from(made)], [false, NOTHING, Array.from(plain)]);
    const png = await makePng(2, 8, 2, [[1, 2, 3, 4, 5, 6]]);
    equal([(await clean(png)).changed, Array.from((await clean(png)).made)], [false, Array.from(png)]);
  });
  test("damaged photos are refused, or keep what is left of them", async function () {
    const plain = await plainJpg();
    const cut = await clean(plain.slice(0, -20));
    equal([cut.cut, cut.made.length], [true, plain.length - 20]);
    const at = plain.length - 2; // a part of the picture could be in what isn't known
    equal([await refusal(new Uint8Array([...plain.subarray(0, at), 0xff, 0xe5, 0, 2, 1, 2, 3, 0xff, 0xd9])), await refusal(plain.slice(0, 60))], ["damaged", "damaged"]);
    const png = await makePng(2, 8, 2, [[1, 2, 3, 4, 5, 6]]);
    equal(await refusal(png.slice(0, -14)), "damaged");
  });
  test("the texts of a PNG are found and removed, also packed ones and what was cropped", async function () {
    const rows = [[1, 2, 3, 4, 5, 6]];
    const plain = await makePng(2, 8, 2, rows);
    const digits = codes("\nexif\n  10\n" + [...codes("Exif\0\0"), ...exifWith({ 0x8825: PLACE })].map(function (n) { return n.toString(16).padStart(2, "0"); }).join("").replace(/(.{72})/g, "$1\n"));
    const more = [
      ...chunk("tEXt", codes("Author\0Sara")), ...chunk("tEXt", codes("parameters\0SecretWish")), ...chunk("tEXt", codes("Software\0SecretProgram")),
      ...chunk("zTXt", codes("Raw profile type exif\0\0"), Array.from(await packed(new Uint8Array(digits), CompressionStream))),
      ...chunk("iTXt", codes("Description\0"), [1, 0], codes("ar\0وصف\0"), Array.from(await packed(new Uint8Array(codes("وصف سري")), CompressionStream))),
      ...chunk("tIME", [...two(2022), 2, 3, 4, 5, 6]), ...chunk("eXIf", exifWith({ 0x0112: [3, 1, [0, 6]] })), ...chunk("pHYs", [...four(72), ...four(36), 0]),
    ];
    const photo = new Uint8Array([...plain.subarray(0, 33), ...more, ...plain.subarray(33), ...plain.subarray(33)]);
    const { facts, made, text } = await clean(photo);
    equal(facts, { ...NOTHING, place: "30.04440, 31.23570", time: "2022-02-03", name: "Sara", text: "SecretWish. وصف سري", copy: true });
    equal(text.match(/[A-Za-z]{4}(?=[^]{0,4})/g).filter(function (name) { return ["tEXt", "zTXt", "iTXt", "tIME", "eXIf", "pHYs", "IDAT", "IEND"].includes(name); }), ["eXIf", "pHYs", "IDAT", "IEND"]);
    const image = await Images.openImage(made);
    equal([image.turns, await pixelsOf(image)], [1, rows]);
    equal(new DataView(made.buffer).getUint32(text.indexOf("eXIf") + 4 + 26), 0xd6674b69); // the check sum, worked out by another program
  });

  // A photo with an HDR layer of this shape, mentioned the way Google does it, and in a list.
  async function hdrPhoto(width, height) {
    const hdr = 'xmlns:h="' + AT + 'adobe.com/hdr-gain-map/1.0/" h:Version="1.0"';
    const small = await plainJpg();
    const size = small.findIndex(function (byte, i) { return byte === 0xff && small[i + 1] === 0xc0; }) + 5;
    small.set([...two(height), ...two(width)], size);
    const layer = [0xff, 0xd8, ...xmpIn(hdr + ' h:HDRCapacityMax="2.5" h:Other="SecretLayer"><h:GainMapMax><rdf:Seq><rdf:li>1</rdf:li><rdf:li>2</rdf:li><rdf:li>3</rdf:li></rdf:Seq></h:GainMapMax>'),
      ...exifIn(CAMERA), ...small.subarray(2)];
    return jpgWith([exifIn(CAMERA), xmpIn(hdr + ">SecretXmp"), segment(0xe2, codes("MPF\0SecretList"))], [...layer, ...codes("ftyp SecretVideo")]);
  }
  test("the layer for HDR screens is kept, without what is hidden in it", async function () {
    const { made, text, dimmed, facts } = await clean(await hdrPhoto(32, 24));
    equal([dimmed, facts.video, text.match(/Secret|Canon/g)], [false, true, null]);
    // The list says where the layer begins, counted from inside the list.
    const list = text.indexOf("MPF\0") + 4, view = new DataView(made.buffer);
    const start = view.getUint32(list + 50 + 16 + 8) + list, length = view.getUint32(list + 50 + 16 + 4);
    equal([start, start + length], [view.getUint32(list + 50 + 4), made.length]);
    equal([text.slice(start - 2, start + 2), text.slice(-2)], ["\xff\xd9\xff\xd8", "\xff\xd9"]);
    equal(text.includes('Item:Length="' + length + '"'), true);
    const layer = text.slice(start);
    equal(['hdrgm:HDRCapacityMax="2.5"', "<hdrgm:GainMapMax><rdf:Seq><rdf:li>1</rdf:li><rdf:li>2</rdf:li><rdf:li>3</rdf:li></rdf:Seq>"].map(function (part) { return layer.includes(part); }), [true, true]);
    equal(pictureIn(made.subarray(start)), pictureIn(await plainJpg()));
  });
  test("a layer that doesn't fit the photo goes, and that is said", async function () {
    const { made, dimmed } = await clean(await hdrPhoto(32, 12));
    equal([dimmed, pictureIn(made), made.length < 2 * (await plainJpg()).length], [true, pictureIn(await plainJpg()), true]);
  });
  test("a photo in a PDF is read the same way", async function () {
    equal(Photos.readHidden(await jpgWith([exifIn(CAMERA)])).place, "30.04440, 31.23570");
    equal([Photos.readHidden(await plainJpg()), Photos.readHidden(new Uint8Array(3))], [null, null]);
  });
  test("a ZIP is the same as when the library makes it from all files at once", async function () {
    const files = { "a.jpg": new Uint8Array([1, 2, 3]), "صورة.png": new Uint8Array(70000).fill(7), "empty.pdf": new Uint8Array(0) };
    const zip = new Uint8Array(await (await Work.makeZip(Object.entries(files).map(function ([name, bytes], i) { return [name, i ? new Blob([bytes]) : bytes]; }))).arrayBuffer());
    const whole = window.fflate.zipSync(files, { level: 0 });
    // The time is in it, and may be a moment later.
    const withoutTime = function (bytes) {
      const view = new DataView(bytes.buffer, bytes.byteOffset), copy = Array.from(bytes);
      for (let i = 0; i + 4 <= bytes.length; i++) {
        const mark = view.getUint32(i, true);
        if (mark === 0x04034b50) copy.fill(0, i + 10, i + 14);
        if (mark === 0x02014b50) copy.fill(0, i + 12, i + 16);
      }
      return copy;
    };
    equal(withoutTime(zip), withoutTime(whole));
    equal(Object.keys(window.fflate.unzipSync(zip)), Object.keys(files));
  });

  group("Making images smaller");

  const Resize = window.ResizeWork;

  // A picture of this size with a color in each quarter: red and green above, blue and white below.
  const QUARTERS = { R: [220, 30, 30], G: [30, 170, 60], B: [40, 60, 210], W: [250, 250, 250] };
  async function quarters(width, height, type = "image/png", quality = 0.95) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext("2d");
    Object.values(QUARTERS).forEach(function (color, i) {
      pen.fillStyle = "rgb(" + color + ")";
      pen.fillRect(i % 2 * width / 2, i > 1 ? height / 2 : 0, width / 2, height / 2);
    });
    const blob = await new Promise(function (done) { canvas.toBlob(done, type, quality); });
    return new Uint8Array(await blob.arrayBuffer());
  }
  // Which color is in each quarter of an image, such as "RGBW".
  async function look(blob) {
    const picture = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = picture.width;
    canvas.height = picture.height;
    const pen = canvas.getContext("2d");
    pen.drawImage(picture, 0, 0);
    return [[1, 1], [3, 1], [1, 3], [3, 3]].map(function ([x, y]) {
      const { data } = pen.getImageData(picture.width * x / 4, picture.height * y / 4, 1, 1);
      const near = Object.keys(QUARTERS).find(function (name) { return QUARTERS[name].every(function (value, c) { return Math.abs(value - data[c]) < 25; }); });
      return data[3] < 128 ? "-" : near || "?";
    }).join("");
  }
  // Opens an image and makes the new one, with the choices of the screen.
  async function resize(bytes, limits, kind = "", quality = 0.8) {
    const image = await Resize.openImage(new Blob([bytes]));
    const plan = { ...Resize.planSize(image, limits), kind: Resize.planKind(image, kind, true), quality, exact: !limits.most };
    const made = await Resize.makeImage(image, plan);
    const text = new TextDecoder("latin1").decode(await made.blob.arrayBuffer());
    return { image, ...made, text, shape: [made.kind, made.width + "x" + made.height, made.kept], look: await look(made.blob) };
  }
  // A WebP is a row of parts.
  function webpPart(name, data) { const n = data.length; return [...codes(name), n & 255, n >> 8 & 255, n >> 16, 0, ...data, ...(n & 1 ? [0] : [])]; }
  // A chunk of a PNG with the right check sum. Browsers look at it.
  function chunkWithSum(name, data) {
    const inside = [...codes(name), ...data];
    let sum = -1;
    for (const byte of inside) {
      sum ^= byte;
      for (let i = 0; i < 8; i++) sum = sum >>> 1 ^ (sum & 1 ? 0xedb88320 : 0);
    }
    return [...four(data.length), ...inside, ...four(~sum)];
  }
  // The last part of a browser's WebP holds the picture. Chromium writes a color profile before it.
  function onlyPicture(webp) {
    const at = new TextDecoder("latin1").decode(webp).search(/VP8[ L]/);
    return Array.from(webp.subarray(at));
  }
  function webpOf(...parts) { const n = parts.flat().length + 4; return new Uint8Array([...codes("RIFF"), n & 255, n >> 8 & 255, n >> 16, 0, ...codes("WEBP"), ...parts.flat()]); }

  test("the longest side gets the chosen limit, and small images keep their size", function () {
    const plan = function (width, height, limits) { const p = Resize.planSize({ width, height }, limits); return [p.width, p.height, p.isLong]; };
    equal([plan(4000, 3000, { most: 1920 }), plan(3000, 4000, { most: 1920 }), plan(800, 600, { most: 1920 }), plan(4000, 3000, { most: 0 })],
      [[1920, 1440, false], [1440, 1920, false], [800, 600, false], [4000, 3000, false]]);
    equal([plan(1080, 2400, { most: 1920 }), plan(1080, 9000, { most: 1920 }), plan(700, 9000, { most: 1920 }), plan(9000, 1, { most: 1920 })],
      [[864, 1920, false], [768, 6400, true], [700, 9000, true], [9000, 1, true]]);
  });
  test("a typed size is a limit for the width, the height or both", function () {
    const plan = function (width, height) { const p = Resize.planSize({ width: 4000, height: 3000 }, { width, height }); return p.width + "x" + p.height; };
    equal([plan(800, 0), plan(0, 600), plan(800, 800), plan(800, 300), plan(9000, 0), plan(0, 0)], ["800x600", "800x600", "800x600", "400x300", "4000x3000", "4000x3000"]);
    equal(["800", " 1200 ", "٨٠٠", "", "0", "-5", "8oo", "80.5"].map(App.readPixels), [800, 1200, 800, 0, null, null, null, null]);
  });
  test("the format stays, unless the browser can't save it", function () {
    const plan = function (kind, seeThrough, wanted, canWebp) { return Resize.planKind({ kind, seeThrough }, wanted, canWebp); };
    equal([plan("JPG", false, "", true), plan("PNG", true, "", true), plan("WebP", false, "", true), plan("PNG", true, "JPG", true)], ["JPG", "PNG", "WebP", "JPG"]);
    equal([plan("WebP", false, "", false), plan("WebP", true, "", false), plan("GIF", false, "", true), plan("BMP", false, "", true), plan("AVIF", true, "", true)], ["JPG", "PNG", "PNG", "JPG", "PNG"]);
  });
  test("a photo becomes smaller, and nothing hidden is left", async function () {
    const plain = await quarters(400, 200, "image/jpeg");
    const photo = new Uint8Array([0xff, 0xd8, ...exifIn({ ...CAMERA, 0x0112: [3, 1, [0, 1]] }), ...plain.subarray(2), ...codes("ftypSecretVideo")]);
    for (const kind of ["JPG", "PNG", "WebP"]) {
      const { shape, look, text, blob } = await resize(photo, { most: 100 }, kind);
      equal([shape, look, /Secret|Canon|Exif/.test(text)], [[kind, "100x50", false], "RGBW", false]);
      if (kind !== "WebP") equal((await clean(new Uint8Array(await blob.arrayBuffer()))).facts, NOTHING);
    }
  });
  test("photos come out the right way up, whichever way they were stored", async function () {
    const jpg = await quarters(40, 20, "image/jpeg"), webp = await quarters(40, 20, "image/webp");
    const parts = onlyPicture(webp);
    const seen = { JPG: [], WebP: [] };
    for (let way = 1; way <= 8; way++) {
      const list = { 0x0112: [3, 1, [0, way]] };
      const photos = [new Uint8Array([0xff, 0xd8, ...exifIn(list), ...jpg.subarray(2)]), webpOf(webpPart("VP8X", [8, 0, 0, 0, 39, 0, 0, 19, 0, 0]), parts, webpPart("EXIF", exifWith(list)))];
      for (const photo of photos) {
        const { shape, look, image } = await resize(photo, { width: way > 4 ? 10 : 20, height: 0 });
        seen[image.kind].push(shape[1] + look);
      }
    }
    const wanted = ["20x10RGBW", "20x10GRWB", "20x10WBGR", "20x10BWRG", "10x20RBGW", "10x20BRWG", "10x20WGBR", "10x20GWRB"];
    equal(seen, { JPG: wanted, WebP: wanted });
  });
  test("see-through parts stay in PNG and WebP, and become white in JPG", async function () {
    const png = await picture(40, 20); // only the first quarter has a color
    const seen = [];
    for (const kind of ["PNG", "WebP", "JPG"]) {
      const { look, image } = await resize(png, { width: 20, height: 0 }, kind);
      seen.push(image.seeThrough, look.slice(1));
    }
    equal(seen, [true, "---", true, "---", true, "WWW"]);
    equal((await Resize.openImage(new Blob([await quarters(10, 10)]))).seeThrough, false);
  });
  test("an image isn't made again when the file wouldn't get smaller, unless its size was typed", async function () {
    const plain = await quarters(200, 100);
    const secret = new Uint8Array([...plain.subarray(0, 33), ...chunkWithSum("tEXt", codes("Comment\0SecretText")), ...plain.subarray(33)]);
    const same = await resize(secret, { most: 1920 });
    equal([same.shape, same.text.includes("Secret"), same.blob.size < secret.length], [["PNG", "200x100", true], false, true]);
    equal((await resize(secret, { most: 199 })).shape, ["PNG", "200x100", true]);
    equal((await resize(secret, { width: 199, height: 0 })).shape, ["PNG", "199x100", false]);
    // It can't be cleaned, so it's made again.
    const clean = window.PhotoDetails.cleanPhoto;
    try {
      window.PhotoDetails.cleanPhoto = async function () { throw new Error("test"); };
      equal((await resize(secret, { most: 1920 })).shape, ["PNG", "200x100", false]);
    } finally { window.PhotoDetails.cleanPhoto = clean; }
    // Saved with a low quality before.
    const poor = await quarters(300, 200, "image/jpeg", 0.2);
    equal([(await resize(poor, { most: 0 }, "", 0.92)).shape, (await resize(poor, { most: 0 }, "PNG")).shape], [["JPG", "300x200", true], ["PNG", "300x200", false]]);
    const webp = await quarters(300, 200, "image/webp", 0.1);
    equal((await resize(webp, { most: 0 }, "", 0.92)).shape, ["WebP", "300x200", true]);
  });
  test("a kept WebP loses what is hidden in it", async function () {
    const webp = await quarters(40, 20, "image/webp");
    const full = webpOf(webpPart("VP8X", [12, 0, 0, 0, 39, 0, 0, 19, 0, 0]), onlyPicture(webp), webpPart("EXIF", exifWith(CAMERA)), webpPart("XMP ", codes("SecretXmp")), webpPart("odd!", codes("SecretOdd")));
    const made = Resize.cleanWebp(new Uint8Array([...full, ...codes("SecretEnd")]));
    equal([Array.from(made), await look(new Blob([made]))], [Array.from(webpOf(webpPart("VP8X", [0, 0, 0, 0, 39, 0, 0, 19, 0, 0]), onlyPicture(webp))), "RGBW"]);
  });
  // Small WebPs that browsers can't make: saved without loss, with see-through parts, and moving.
  const fromText = function (text) { return Uint8Array.from(atob(text), function (letter) { return letter.charCodeAt(0); }); };
  const EXACT_WEBP = fromText("UklGRkwAAABXRUJQVlA4TD8AAAAvAkAAAC+gIAABRBzxzHhD3CDItllGcH+oe5ziCtq2YfoAlURJj9zmPw7iz0ZS27QHCtlGgFO7R+hULqL/cVYA");
  const CLEAR_WEBP = fromText("UklGRkAAAABXRUJQVlA4TDQAAAAvAkAAEC8gJk3xXlFIQBD9H4xI26Z4/P6lnkCAojZx1lphp+KptgMEgQBlrDjijIj+x10B");
  const MOVING_WEBP = fromText("UklGRqgAAABXRUJQVlA4WAoAAAACAAAADwAABwAAQU5JTQYAAAAAAAAAAABBTk1GTgAAAAAAAAAAAA8AAAcAAGQAAAJWUDhMNgAAAC8PwAEAHyAkIP5XM2ySrBILJn8Q8wcIUCBAjEnQp07M/IdIeWUgzDaa5CRPcr9jiOh/bPC1bkFOTUYmAAAAAAAAAAAADwAABwAAZAAAAFZQOEwOAAAALw/AAQAHEBH9D0RE/wM=");
  // A canvas isn't exact in every browser.
  const isNear = function (rows, wanted, most = 2) { return rows.length === wanted.length && rows.flat().every(function (value, i) { return Math.abs(value - wanted.flat()[i]) <= most; }); };

  test("a moving WebP that has to be turned can be opened", async function () {
    const parts = Array.from(MOVING_WEBP.subarray(12));
    parts[8] |= 8; // says that it has Exif data
    const { shape, look, image } = await resize(webpOf(parts, webpPart("EXIF", exifWith({ 0x0112: [3, 1, [0, 6]] }))), { most: 0 }, "PNG");
    equal([shape, look, image.moves], [["PNG", "8x16", false], "BRWG", true]);
  });
  test("for a PDF, a WebP that was saved without loss keeps every pixel", async function () {
    const wanted = [[1, 2, 3, 200, 100, 50, 0, 255, 0], [255, 255, 255, 17, 34, 51, 250, 5, 120]];
    const image = await Resize.openWebp(EXACT_WEBP);
    equal([image.width, image.height, image.filter, image.color, image.moves], [3, 2, "FlateDecode", "RGB", false]);
    const own = window.ImageDecoder;
    if (own) equal(await pixelsOf(image), wanted);
    try { // some browsers don't have it
      window.ImageDecoder = undefined;
      equal(isNear(await pixelsOf(await Resize.openWebp(EXACT_WEBP)), wanted), true);
    } finally { window.ImageDecoder = own; }
  });
  test("for a PDF, the see-through parts of a WebP are put on white", async function () {
    const rows = await pixelsOf(await Resize.openWebp(CLEAR_WEBP));
    equal(isNear(rows, [[255, 255, 255, 10, 20, 30, 204, 204, 204], [255, 0, 0, 153, 153, 255, 9, 9, 9]]) || rows, true);
    const lossy = await Resize.openWebp(new Uint8Array(await (await Resize.makeImage(await Resize.openImage(new Blob([await picture(40, 20)])), { width: 40, height: 20, kind: "WebP", quality: 0.8 })).blob.arrayBuffer()));
    equal((await pixelsOf(lossy)).map(function (row) { return row[row.length - 1] > 250; }).includes(false), false);
  });
  test("for a PDF, any other WebP becomes a JPG, with its colors and the way to turn it, but nothing hidden", async function () {
    const photo = onlyPicture(await quarters(1200, 900, "image/webp")), profile = Array.from((await openSample("photo.jpg")).profile);
    const full = webpOf(webpPart("VP8X", [0x2c, 0, 0, 0, 175, 4, 0, 131, 3, 0]), webpPart("ICCP", profile), photo, webpPart("EXIF", exifWith(CAMERA)), webpPart("XMP ", codes("SecretXmp")));
    const image = await Resize.openWebp(full);
    equal([image.width, image.height, image.turns, image.mirrored, image.filter, image.color, image.moves], [1200, 900, 1, false, "DCTDecode", "RGB", false]);
    equal(Array.from(image.profile), profile);
    // The numbers of the picture don't change, only what they mean.
    equal([await look(image.data), await look((await Resize.openWebp(webpOf(photo))).data)], ["RGBW", "RGBW"]);
    const pdf = Images.makeImagePdf([image], "image");
    equal(/Secret|Canon|Exif|JFIF|WEBP/.test(new TextDecoder("latin1").decode(await pdf.arrayBuffer())), false);
    equal(/Secret|Canon|Exif/.test(new TextDecoder("latin1").decode(await image.preview.arrayBuffer())), false);
    equal(await lookAt(pdf, 1, CORNERS), [1, "75x100", "##.#"]); // blue and red, white and green
  });
  test("for a PDF, a small WebP keeps every pixel, unless that takes many bytes", async function () {
    const small = await Resize.openWebp(await quarters(80, 40, "image/webp"));
    const row = (await pixelsOf(small))[5];
    equal([small.filter, isNear([row.slice(0, 3), row.slice(-3)], [QUARTERS.R, QUARTERS.G], 6) || row], ["FlateDecode", true]);
    const canvas = document.createElement("canvas"), noise = new ImageData(400, 400);
    canvas.width = canvas.height = 400;
    noise.data.set(noise.data.map(function (_, i) { return i % 4 === 3 ? 255 : i * 7919 % 251; }));
    canvas.getContext("2d").putImageData(noise, 0, 0);
    const busy = await new Promise(function (done) { canvas.toBlob(done, "image/webp", 0.9); });
    const { filter, data } = await Resize.openWebp(new Uint8Array(await busy.arrayBuffer()));
    equal([filter, data.size > 1e5 || data.size], ["DCTDecode", true]); // a poor quality would take far less
  });
  test("for a PDF, a moving WebP gives its first picture", async function () {
    const image = await Resize.openWebp(MOVING_WEBP);
    const rows = await pixelsOf(image), at = function (x, y) { return rows[y].slice(x * 3, x * 3 + 3); };
    equal([image.moves, image.width, image.height, isNear([at(1, 1), at(14, 1), at(1, 6), at(14, 6)], Object.values(QUARTERS))], [true, 16, 8, true]);
  });
  test("for a PDF, a WebP that is damaged, too large or spoiled isn't used", async function () {
    const photo = await quarters(1200, 900, "image/webp"), codes = [];
    const attempt = async function (bytes) { try { await Resize.openWebp(bytes); codes.push("fine"); } catch (error) { codes.push(error.code); } };
    await attempt(photo.subarray(0, photo.length - 20));
    await attempt(webpOf(webpPart("VP8 ", [1, 2, 3, 4])));
    await attempt(photo.subarray(0, 14));
    await attempt(webpOf(onlyPicture(photo), webpPart("EXIF", exifWith(CAMERA))).slice(0, -20)); // the picture is there, but not the rest
    const canvas = HTMLCanvasElement.prototype, own = canvas.toBlob, pen = CanvasRenderingContext2D.prototype, read = pen.getImageData, fill = pen.fillRect;
    try {
      canvas.toBlob = function (done) { done(null); };
      await attempt(photo);
      canvas.toBlob = own;
      pen.getImageData = function (...where) { const image = read.apply(this, where); image.data.set(image.data.map(function () { return Math.random() * 256; })); return image; };
      await attempt(photo);
      await attempt(CLEAR_WEBP);
    } finally {
      canvas.toBlob = own;
      pen.getImageData = read;
    }
    try {
      pen.fillRect = function (x, y, width, height) { if (width !== 3) fill.call(this, x, y, width, height); }; // no memory left for this canvas
      await attempt(CLEAR_WEBP);
    } finally { pen.fillRect = fill; }
    equal(codes, ["damaged", "damaged", "damaged", "damaged", "tooLarge", "blocked", "blocked", "tooLarge"]);
  });
  test("moving images and photos that were cut short are noticed", async function () {
    const frame = [0x21, 0xf9, 4, 0, 5, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
    const gif = function (frames) { return new Uint8Array([...codes("GIF89a"), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 0, 0, ...new Array(frames).fill(frame).flat(), 0x3b]); };
    const plain = await quarters(40, 20), jpg = await quarters(400, 200, "image/jpeg");
    const png = new Uint8Array([...plain.subarray(0, 33), ...chunkWithSum("acTL", [...four(1), ...four(0)]), ...chunkWithSum("fcTL", [...four(0), ...four(40), ...four(20), ...four(0), ...four(0), 0, 1, 0, 1, 0, 0]), ...plain.subarray(33)]);
    const open = async function (bytes) { const { kind, moves, cut } = await Resize.openImage(new Blob([bytes])); return [kind, moves, cut]; };
    equal([await open(gif(1)), await open(gif(2)), await open(plain), await open(png)], [["GIF", false, false], ["GIF", true, false], ["PNG", false, false], ["PNG", true, false]]);
    equal([await open(jpg), await open(jpg.subarray(0, jpg.length - 40))], [["JPG", false, false], ["JPG", false, true]]);
  });
  test("a picture that the browser spoiled isn't given out", async function () {
    const own = HTMLCanvasElement.prototype.toBlob, pen = CanvasRenderingContext2D.prototype, read = pen.getImageData;
    const attempt = async function () { try { await resize(photo, { most: 20 }); return "fine"; } catch (error) { return error.code; } };
    const photo = await quarters(40, 40), noise = new Blob([await picture(20, 20)], { type: "image/png" });
    const codes = [];
    try {
      HTMLCanvasElement.prototype.toBlob = function (done) { done(noise); };
      codes.push(await attempt());
      pen.getImageData = function (...where) { const image = read.apply(this, where); image.data.set(image.data.map(function () { return Math.random() * 256; })); return image; };
      codes.push(await attempt());
      HTMLCanvasElement.prototype.toBlob = function (done) { done(null); };
      codes.push(await attempt());
    } finally {
      HTMLCanvasElement.prototype.toBlob = own;
      pen.getImageData = read;
    }
    equal([...codes, await attempt()], ["tooLarge", "blocked", "tooLarge", "fine"]);
  });

  group("Making images of pages");

  test("pages get the chosen size, very long ones more, and none too much for a phone", function () {
    const plan = function (width, height, most) { const { longest, isLong } = App.planPage({ width, height }, most); return longest + (isLong ? " long" : ""); };
    equal([plan(595, 842, 1920), plan(842, 595, 3500), plan(30, 40, 1280), plan(200, 1000, 1000)], ["1920", "3500", "1280", "2000 long"]);
    equal([plan(100, 3000, 1920), plan(5000, 5000, 5000), plan(1, 100000, 3500)], ["16000 long", "4000", "16000 long"]);
  });
  test("a drawn page becomes a file, and an empty or spoiled one isn't given out", async function () {
    const drawn = async function () {
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 200;
      canvas.getContext("2d").drawImage(await createImageBitmap(new Blob([await quarters(300, 200)])), 0, 0);
      return canvas;
    };
    const kinds = [];
    for (const kind of ["JPG", "PNG"]) {
      const canvas = await drawn(), blob = await Resize.savePage(canvas, kind, 0.9);
      kinds.push([blob.type, await look(blob), canvas.width]);
    }
    equal(kinds, [["image/jpeg", "RGBW", 0], ["image/png", "RGBW", 0]]);

    const attempt = async function (canvas) { try { await Resize.savePage(canvas, "PNG", 0.9); return "fine"; } catch (error) { return error.code; } };
    const empty = document.createElement("canvas"); // as when a phone has no memory left
    const own = HTMLCanvasElement.prototype.toBlob, other = new Blob([await picture(300, 200)], { type: "image/png" });
    const codes = [await attempt(empty)];
    try {
      for (const [blob, canvas] of [[other, await drawn()], [null, await drawn()]]) {
        HTMLCanvasElement.prototype.toBlob = function (done) { done(blob); };
        codes.push(await attempt(canvas));
        HTMLCanvasElement.prototype.toBlob = own;
      }
    } finally { HTMLCanvasElement.prototype.toBlob = own; }
    equal(codes, ["tooLarge", "tooLarge", "tooLarge"]);
  });

  group("Making a PDF smaller");

  const Compress = window.CompressWork;

  // The pixels of a photo: the four quarters of quarters(), with noise like that of a camera. "parts" is 1 for gray.
  function photoPixels(width, height, parts = 3) {
    const colors = Object.values(QUARTERS), pixels = new Uint8Array(width * height * parts);
    let noise = 1;
    for (let y = 0, at = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        noise = noise * 16807 % 2147483647;
        const color = colors[(x < width / 2 ? 0 : 1) + (y < height / 2 ? 0 : 2)];
        for (let p = 0; p < parts; p++) pixels[at++] = color[p] + noise % 17 - 12;
      }
    }
    return pixels;
  }
  async function photoJpg(width, height, quality = 0.95) {
    const pixels = photoPixels(width, height), image = new ImageData(width, height);
    for (let i = 0; i < width * height; i++) image.data.set([...pixels.subarray(i * 3, i * 3 + 3), 255], i * 4);
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    canvas.getContext("2d").putImageData(image, 0, 0);
    const blob = await new Promise(function (done) { canvas.toBlob(done, "image/jpeg", quality); });
    return new Uint8Array(await blob.arrayBuffer());
  }
  // Makes a PDF with images: { data, w, h, dict, mask: { data, dict } } by name. "pages" has the size and the instructions of each page.
  function pdfWith(images, pages, change) {
    return makePdf(pages.map(function ([size]) { return size; }), async function (doc, Lib) {
      const { context } = doc, all = {};
      const add = function ({ data, w, h, dict, mask }) {
        const base = { Type: "XObject", Subtype: "Image", Width: w, Height: h, BitsPerComponent: 8, ColorSpace: "DeviceRGB" };
        return context.register(context.stream(data, { ...base, ...dict, ...(mask ? { SMask: add({ w, h, ...mask, dict: { ColorSpace: "DeviceGray", ...mask.dict } }) } : {}) }));
      };
      for (const key in images) all[key] = add(images[key]);
      doc.getPages().forEach(function (page, i) {
        page.node.set(Lib.PDFName.of("Resources"), context.obj({ XObject: all }));
        page.node.set(Lib.PDFName.of("Contents"), context.register(context.stream(pages[i][1])));
      });
      if (change) await change(doc, Lib, all);
    });
  }
  // Makes all three PDFs and opens them. "images" has the images of each, as { shape, bytes, dict, get }, in the order of the names.
  async function compress(file, password) {
    let look = null;
    const result = await Compress.compressPdf(file.slice().buffer, password, async function () {}, function (one) { look = one; });
    const docs = [];
    for (const pdf of result.pdfs) docs.push((await Work.openPdf(await pdf.arrayBuffer())).doc);
    const images = docs.map(function (doc) {
      const name = window.PDFLib.PDFName.of, list = doc.getPage(0).node.Resources()?.lookup(name("XObject"));
      return (list ? list.entries() : []).map(function ([key]) {
        const { dict } = list.lookup(key), get = function (key) { return String(dict.lookup(name(key))).replace(/\s+/g, " "); };
        return { dict, get, bytes: list.lookup(key).getContents(), shape: get("Width") + "x" + get("Height") };
      });
    });
    return { ...result, docs, images, look };
  }
  const FULL = [[600, 600], "q 600 0 0 600 0 0 cm /A Do Q"]; // a page of 600 by 600 points with one image on all of it
  function shapes3(result) { return result.images.map(function ([image]) { return image.shape; }); }

  test("a scan gets fewer pixels at each level, and shows the same", async function () {
    const jpg = await photoJpg(2000, 2000);
    const file = await pdfWith({ A: { data: jpg, w: 2000, h: 2000, dict: { Filter: "DCTDecode" } } }, [FULL]);
    const result = await compress(file);
    equal([shapes3(result), result.changed, result.failed], [["1667x1667", "1250x1250", "833x833"], [1, 1, 1], 0]);
    const sizes = result.pdfs.map(function (pdf) { return pdf.size; });
    equal([sizes[0] < file.length / 2, sizes[1] < sizes[0], sizes[2] < sizes[1]], [true, true, true]);
    for (const [image] of result.images) equal([await look(new Blob([image.bytes])), image.get("ColorSpace"), image.get("Filter")], ["RGBW", "/DeviceRGB", "/DCTDecode"]);
    for (const pdf of result.pdfs) await Compress.checkPdf(pdf, 1);
    equal(await codeOf(Compress.checkPdf(result.pdfs[0], 2)), "damaged");
  });
  test("a gray scan stays gray, and colors keep their meaning", async function () {
    const [w, h] = [1500, 1500], gray = await packed(photoPixels(w, h, 1), CompressionStream), jpg = await photoJpg(w, h);
    const profile = new Uint8Array(200);
    profile.set(codes("GRAY"), 16);
    const file = await pdfWith({
      A: { data: gray, w, h, dict: { ColorSpace: "DeviceGray", Filter: "FlateDecode" } },
      B: { data: jpg, w, h, dict: { Filter: "DCTDecode", Decode: [1, 0, 1, 0, 1, 0] } },
      C: { data: gray, w, h, dict: { ColorSpace: "DeviceGray", Filter: "FlateDecode", Interpolate: true } },
    }, [[[600, 600], "q 300 0 0 300 0 0 cm /A Do /B Do /C Do Q"]], function (doc, Lib, all) {
      const list = doc.context.obj(["ICCBased", doc.context.register(doc.context.stream(profile, { N: 1 }))]);
      doc.context.lookup(all.C).dict.set(Lib.PDFName.of("ColorSpace"), list);
    });
    const [a, b, c] = (await compress(file)).images[1];
    equal([a, b, c].map(function (image) { return image.shape; }), ["625x625", "625x625", "625x625"]);
    // A JPG says in its frame how many colors it has: 1 for gray.
    const colorsIn = function ({ bytes }) { return bytes[bytes.findIndex(function (byte, i) { return byte === 0xff && bytes[i + 1] === 0xc0; }) + 9]; };
    equal([a, b, c].map(colorsIn), [1, 3, 1]);
    equal([a.get("ColorSpace"), b.get("Decode"), c.get("ColorSpace").startsWith("[ /ICCBased")], ["/DeviceGray", "[ 1 0 1 0 1 0 ]", true]);
  });
  test("a gray JPG has the right pixels, in all sizes and qualities", async function () {
    const { makeGrayJpg } = window.ShrinkWork.shrinkWork(window);
    // How far the pixels of a JPG are from the ones it was made of, on average.
    const apartFrom = async function (blob, pixels, w, h) {
      const picture = await createImageBitmap(blob), canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), pen = canvas.getContext("2d");
      pen.drawImage(picture, 0, 0);
      const { data } = pen.getImageData(0, 0, w, h);
      equal([picture.width, picture.height, Math.abs(data[0] - data[2]) < 4], [w, h, true]);
      return pixels.reduce(function (sum, value, i) { return sum + Math.abs(value - data[i * 4 + 1]); }, 0) / pixels.length;
    };
    for (const [w, h] of [[1, 1], [8, 8], [17, 3], [200, 131]]) {
      // Soft on the left, and with hard edges like those of text on the right.
      const pixels = new Uint8Array(w * h).map(function (_, i) {
        const x = i % w, y = Math.floor(i / w);
        return x < w / 2 ? 128 + 100 * Math.sin(x / 9) * Math.cos(y / 7) : (x * 7 + y * 3) % 11 < 4 ? 20 : 235;
      });
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h }), image = new ImageData(w, h);
      pixels.forEach(function (value, i) { image.data.set([value, value, value, 255], i * 4); });
      canvas.getContext("2d").putImageData(image, 0, 0);
      for (const quality of [0.3, 0.7, 0.95]) {
        const own = await apartFrom(new Blob([makeGrayJpg(pixels, w, h, quality)]), pixels, w, h);
        const usual = await apartFrom(await new Promise(function (done) { canvas.toBlob(done, "image/jpeg", quality); }), pixels, w, h);
        equal([w, quality, own < usual * 1.1 + 1.5], [w, quality, true]);
      }
    }
  });
  test("a logo keeps its see-through parts, without a dark edge", async function () {
    // A white circle on black, where only the circle can be seen.
    const [w, h] = [1200, 1200], inside = function (i) { return Math.hypot(i % w - 600, Math.floor(i / w) - 600) < 400; };
    const noise = photoPixels(w, h, 1), data = new Uint8Array(w * h * 3).map(function (_, i) { return inside(Math.floor(i / 3)) ? 240 + noise[i % noise.length] % 15 : 0; });
    const cover = new Uint8Array(w * h).map(function (_, i) { return inside(i) ? 255 : 0; });
    const full = new Uint8Array(w * h).fill(255);
    const file = await pdfWith({ A: { data, w, h, mask: { data: cover } }, B: { data: photoPixels(w, h), w, h, mask: { data: full } } }, [[[600, 600], "q 300 0 0 300 0 0 cm /A Do /B Do Q"]]);
    const [a, b] = (await compress(file)).images[1];
    const mask = a.dict.lookup(window.PDFLib.PDFName.of("SMask"));
    equal([a.shape, b.shape, b.get("SMask"), String(mask.dict.get(window.PDFLib.PDFName.of("Width")))], ["625x625", "625x625", "undefined", "625"]);
    const picture = await createImageBitmap(new Blob([a.bytes]));
    const canvas = Object.assign(document.createElement("canvas"), { width: 625, height: 625 }), pen = canvas.getContext("2d");
    pen.drawImage(picture, 0, 0);
    const row = pen.getImageData(0, 312, 625, 1).data, seen = window.PDFLib.decodePDFRawStream(mask).decode().subarray(312 * 625, 313 * 625);
    let darkest = 255;
    seen.forEach(function (value, x) { if (value > 40) darkest = Math.min(darkest, row[x * 4]); });
    equal([darkest > 200, seen[0], seen[312]], [true, 0, 255]);
  });
  test("images that can't get smaller stay as they are, byte for byte", async function () {
    const [w, h] = [1000, 1000], noise = photoPixels(w, h), many = photoPixels(w * 2, h * 2, 1);
    const kept = {
      A: { data: many.slice(0, w * h / 8), w, h, dict: { BitsPerComponent: 1, ColorSpace: "DeviceGray" } },
      B: { data: many, w, h, dict: { ColorSpace: "DeviceCMYK" } },
      C: { data: noise, w, h, dict: { Mask: [0, 9, 0, 9, 0, 9] } },
      D: { data: many.slice(0, 9000), w, h, dict: { Filter: "JPXDecode" } },
      E: { data: noise, w, h }, // it's never drawn, so nobody knows how large it is
      F: { data: await photoJpg(300, 300, 0.7), w: 300, h: 300, dict: { Filter: "DCTDecode" } }, // has few pixels already
    };
    const file = await pdfWith(kept, [[[600, 600], "q 200 0 0 200 0 0 cm /A Do /B Do /C Do /D Do Q q 600 0 0 600 0 0 cm /F Do Q"]]);
    const { images, changed, parts } = await compress(file), Lib = window.PDFLib;
    equal(changed.slice(0, 1), [0]);
    const contents = function ({ dict, bytes }) { return dict.lookup(Lib.PDFName.of("Filter")) === Lib.PDFName.of("FlateDecode") ? Lib.decodePDFRawStream(Lib.PDFRawStream.of(dict, bytes)).decode() : bytes; };
    Object.values(kept).forEach(function ({ data }, i) { equal(contents(images[0][i]).every(function (value, at) { return value === data[at]; }), true); });
    equal([parts.small > 0, parts.other > parts.small, parts.images > parts.other], [true, true, true]);
  });
  test("an image is as sharp as its largest place needs, also inside other drawings", async function () {
    const image = { data: await photoJpg(2000, 2000), w: 2000, h: 2000, dict: { Filter: "DCTDecode" } };
    const twice = await pdfWith({ A: image }, [[[600, 600], "q 30 0 0 30 0 0 cm /A Do Q"], [[600, 600], "q 300 0 0 300 50 50 cm /A Do Q"]]);
    equal(shapes3(await compress(twice))[1], "625x625");
    const inside = await pdfWith({ A: image }, [[[600, 600], "q 2 0 0 2 0 0 cm /Box Do Q"]], function (doc, Lib, all) {
      const box = doc.context.stream("q 100 0 0 100 0 0 cm /A Do Q", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 100, 100], Matrix: [1.5, 0, 0, 1.5, 0, 0], Resources: { XObject: { A: all.A } } });
      doc.getPage(0).node.Resources().lookup(Lib.PDFName.of("XObject")).set(Lib.PDFName.of("Box"), doc.context.register(box));
    });
    equal(shapes3(await compress(inside))[1], "625x625");
    // A phone app makes a page of 2000 points for a photo of 2000 pixels. That counts as a sheet of A4.
    equal(shapes3(await compress(await pdfWith({ A: image }, [[[2000, 2000], "q 2000 0 0 2000 0 0 cm /A Do Q"]])))[1], "1241x1241");
    // In a pattern, the size isn't known.
    const pattern = await pdfWith({ A: image }, [[[600, 600], "q 30 0 0 30 0 0 cm /A Do Q"]], function (doc, Lib, all) {
      const tile = doc.context.stream("q 500 0 0 500 0 0 cm /A Do Q", { PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 500, 500], XStep: 500, YStep: 500, Resources: { XObject: { A: all.A } } });
      doc.getPage(0).node.Resources().set(Lib.PDFName.of("Pattern"), doc.context.obj({ P: doc.context.register(tile) }));
    });
    equal(shapes3(await compress(pattern)), ["2000x2000", "2000x2000", "2000x2000"]);
  });
  test("numbers of all kinds are read right: palettes, few and many bits, and rows with differences", async function () {
    const { readPixels } = window.ShrinkWork.shrinkWork(window), base = { width: 4, height: 2, bits: 8, samples: 1, predictor: 1, parts: 1 };
    const read = function (bytes, layout) { return Array.from(readPixels(new Uint8Array(bytes), { ...base, ...layout })); };
    equal(read([0x1b, 0xe4], { bits: 2 }), [0, 85, 170, 255, 255, 170, 85, 0]);
    equal(read([0x01, 0xf0, 0x23, 0x45], { bits: 4, palette: new Uint8Array(48).map(function (_, i) { return i; }), parts: 3, height: 1 }).slice(0, 9), [0, 1, 2, 3, 4, 5, 45, 46, 47]);
    equal(read([1, 9, 2, 9, 3, 9, 4, 9], { bits: 16, height: 1 }), [1, 2, 3, 4]);
    equal(read([1, 1, 1, 1, 5, 5, 5, 5], { predictor: 2 }), [1, 2, 3, 4, 5, 10, 15, 20]);
    equal(read([2, 1, 2, 3, 4, 2, 1, 1, 1, 1], { predictor: 15 }), [1, 2, 3, 4, 2, 3, 4, 5]);
    equal(read([0, 255, 1, 2, 3, 4, 5, 6], { inverted: true }), [255, 0, 254, 253, 252, 251, 250, 249]);
    equal(await codeOf(new Promise(function () { read([1, 2, 3], {}); })), "other");
  });
  test("a page is shown before and after the way it's turned", async function () {
    const image = { data: await photoJpg(1600, 1600), w: 1600, h: 1600, dict: { Filter: "DCTDecode" } }, seen = [];
    // Two inches of the page are shown, so on such a small one the whole image is.
    for (const [draw, turn] of [["144 0 0 144 0 0", 0], ["-144 0 0 -144 144 144", 0], ["-144 0 0 144 144 0", 0], ["0 -144 144 0 0 144", 0], ["144 0 0 144 0 0", 90], ["144 0 0 144 0 0", 270], ["100 50 -50 100 60 0", 0]]) {
      const file = await pdfWith({ A: image }, [[[144, 57], "q " + draw + " cm /A Do Q"]], function (doc, Lib) { doc.getPage(0).setRotation(Lib.degrees(turn)); });
      const { look: one } = await compress(file);
      if (!one) { seen.push("none"); continue; }
      const pen = one.before.getContext("2d"), { width, height } = one.before;
      const { data } = pen.getImageData(0, 0, width, height), at = function (x) { return data.slice((Math.floor(height / 2) * width + x) * 4, (Math.floor(height / 2) * width + x) * 4 + 3); };
      const near = function (color) { return Object.keys(QUARTERS).find(function (key) { return QUARTERS[key].every(function (value, c) { return Math.abs(value - color[c]) < 25; }); }); };
      seen.push(near(at(20)) + near(at(width - 20)) + one.page + one.after.length);
    }
    // The left and right half of the piece. It can be from the upper or the lower half of the image.
    equal(seen.map(function (text) { return { RG: "up", BW: "up", WB: "half", GR: "mirrored", BR: "right", WG: "right", GW: "left", RB: "left" }[text.slice(0, 2)] || text; }),
      ["up", "half", seen[2].startsWith("GR") ? "mirrored" : "half", "right", "right", "left", "none"]);
  });
  test("what is packed badly gets smaller without any loss, and things that are there twice are kept once", async function () {
    const font = new Uint8Array(40000).map(function (_, i) { return i * i % 50; });
    const file = await makePdf([[100, 100], [100, 100]], function (doc, Lib) {
      const { context } = doc, name = Lib.PDFName.of;
      doc.getPages().forEach(function (page, i) {
        const own = context.register(context.obj({ Type: "FontDescriptor", FontName: "Own" + i, FontFile2: context.register(context.stream(font, { Length1: font.length })) }));
        page.node.set(name("Resources"), context.obj({ Font: { F: { Type: "Font", Subtype: "TrueType", FontDescriptor: own } } }));
        page.node.set(name("Contents"), context.register(context.stream("BT /F 9 Tf (page " + i + ") Tj ET")));
        page.node.set(name("Thumb"), context.register(context.stream("SecretThumb" + i)));
      });
    });
    const { docs, pdfs, changed } = await compress(file), Lib = window.PDFLib;
    equal([pdfs[0].size < file.length / 5, pdfs[2] === pdfs[0], changed], [true, true, [0, 0, 0]]); // all levels are the same PDF
    const fonts = docs[0].getPages().map(function (page) {
      const get = function (dict, ...keys) { return keys.reduce(function (thing, key) { return thing.lookup(Lib.PDFName.of(key)); }, dict); };
      return get(page.node.Resources(), "Font", "F", "FontDescriptor", "FontFile2");
    });
    const bytes = Lib.decodePDFRawStream(fonts[0]).decode();
    equal([fonts[0] === fonts[1], bytes.length, bytes.every(function (value, i) { return value === font[i]; })], [true, font.length, true]);
    equal([/page 0/, /page 1/, /SecretThumb/].map(function (text) { return text.test(everythingIn(docs[0])); }), [true, true, false]);
  });
  test("details, tags, bookmarks, form fields, layers and attached files stay, and what programs left is gone", async function () {
    const { docs: [doc], marks } = await compress(await makeDetailed());
    const now = Details.readDetails(doc), name = window.PDFLib.PDFName.of;
    equal([now.fields.title.value, now.fields.author.value, now.fields.creator.value, now.fields.keywords.value], ["SecretTitle", "SecretAuthor", "SecretWriter", "one; two"]);
    equal([now.xmp, marks, now.programs, now.photos, now.comments, now.files.length], [null, ["archive"], null, [], ["SecretSara", "SecretOmar"], 2]);
    equal(["StructTreeRoot", "PageLabels", "Names"].map(function (key) { return doc.catalog.has(name(key)); }), [true, true, true]);
    equal(/SecretOldVersion|SecretDrawing/.test(everythingIn(doc)), false);

    const form = (await compress(new Uint8Array(await sample("form.pdf")))).docs[0];
    equal(form.getForm().getFields().length, (await Work.openPdf(await sample("form.pdf"))).doc.getForm().getFields().length);
    const signed = (await compress(new Uint8Array(await sample("signed.pdf")))).pdfs[0];
    equal((await Work.openPdf(await signed.arrayBuffer())).notes, []);
    const locked = new Uint8Array(await sample("locked.pdf"));
    equal([await codeOf(compress(locked)), (await compress(locked, "abc")).docs[0].getPageCount()], ["locked", 6]);
  });
  test("it works without workers too, can be stopped, and refuses spoiled pictures", async function () {
    const file = await pdfWith({ A: { data: await photoJpg(1000, 1000), w: 1000, h: 1000, dict: { Filter: "DCTDecode" } } }, [[[300, 300], "q 300 0 0 300 0 0 cm /A Do Q"]]);
    const own = window.Worker;
    let sizes;
    try {
      window.Worker = function () { throw new Error("no"); };
      sizes = shapes3(await compress(file));
    } finally { window.Worker = own; }
    equal([sizes, shapes3(await compress(file))], [["833x833", "625x625", "417x417"], ["833x833", "625x625", "417x417"]]);

    let steps = 0;
    const stopped = Compress.compressPdf(file.slice().buffer, "", async function (n) { steps++; if (n) throw Work.problem("stopped"); }, function () {});
    equal([await codeOf(stopped), steps > 1], ["stopped", true]);
    const read = CanvasRenderingContext2D.prototype.getImageData;
    try {
      CanvasRenderingContext2D.prototype.getImageData = function (...place) { const image = read.apply(this, place); image.data.forEach(function (_, i) { image.data[i] = i * 7919 % 256; }); return image; };
      equal(await codeOf(compress(file)), "blocked");
    } finally { CanvasRenderingContext2D.prototype.getImageData = read; }
  });
  test("an image that is too large for the device stays as it is, and the others get smaller", async function () {
    const image = async function (size) { return { data: await photoJpg(size, size), w: size, h: size, dict: { Filter: "DCTDecode" } }; };
    const file = await pdfWith({ A: await image(1000), B: await image(1100) }, [[[300, 300], "q 300 0 0 300 0 0 cm /A Do /B Do Q"]]);
    const start = window.ShrinkWork.startWorkers;
    try {
      window.ShrinkWork.startWorkers = async function () {
        const workers = await start();
        return { ...workers, run: function (job) { return job.layout.width === 1100 ? Promise.reject(Work.problem("tooLarge")) : workers.run(job); } };
      };
      const { images, failed, changed } = await compress(file);
      equal([images[1].map(function (one) { return one.shape; }), failed, changed], [["625x625", "1100x1100"], 1, [1, 1, 1]]);
    } finally { window.ShrinkWork.startWorkers = start; }
  });

  group("Reading the drawing of a page");

  // Every step that the reader finds, as "name(values)".
  function stepsOf(text) {
    const steps = [];
    Work.tools.readSteps(Uint8Array.from(text, function (letter) { return letter.charCodeAt(0); }), function (name, values, at) {
      equal(text.slice(at, at + name.length), name);
      steps.push(name + "(" + values.map(String).join(",") + ")");
    });
    return steps.join(" ");
  }
  test("steps are found, with their numbers and names, and nothing inside texts counts", function () {
    equal(stepsOf("q 1 0 -.5 +2. 0 0 cm/Im#201 Do Q"), "q() cm(1,0,-0.5,2,0,0) Do(/Im#201) Q()");
    equal(stepsOf("% Q Q\nBT (Q \\) (Q) Q) Tj<51>Tj[(Q)-3 <51>]TJ ET\rq"), "BT() Tj(null) Tj(null) TJ(null,-3,null) ET() q()");
    equal(stepsOf("/Span <</MCID 0 /Q (Q)>> BDC EMC"), "BDC(/Span,/MCID,0,/Q,null) EMC()");
  });
  test("a small picture between the steps is skipped, even when its data looks like steps", function () {
    equal(stepsOf("q BI /W 2 /H 1 ID Q EI \x01\x80 Q EI Q"), "q() BI() ID(/W,2,/H,1) EI() Q()");
    equal(stepsOf("BI ID Q Q Q"), "BI() ID()"); // it never ends
  });
  test("mistakes never stop the reader", function () {
    equal(["q > Q", "q ] Q", "q } { Q", "q >> Q", "q << [ Q"].map(stepsOf), Array(5).fill("q() Q()"));
    equal(stepsOf("q ) Q"), "q() )() Q()"); // this one is reported
    equal(["q (Q", "q <51", "q /", "q %", "q (\\"].map(stepsOf), Array(5).fill("q()"));
  });
  test("Compress PDF opens a page that has a bracket too many", async function () {
    const image = { data: await photoJpg(1200, 1200), w: 1200, h: 1200, dict: { Filter: "DCTDecode" } };
    const file = await pdfWith({ A: image }, [[[288, 288], "q ) ] > 288 0 0 288 0 0 cm /A Do Q"]]);
    const { changed } = await Compress.compressPdf(file, "", async function () {}, function () {});
    equal(changed, [1, 1, 1]);
  });

  group("Putting numbers on pages");

  const Numbers = window.NumbersWork;
  const PLACES = ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"];

  async function addNumbers(file, wish, password = "") {
    const { pages } = await Work.openPdf(file.slice(0), password);
    const usual = { pages: pages.map(function (_, i) { return i + 1; }), first: 1, style: "number", place: "bottom-center", points: 12 };
    return new Uint8Array(await (await Numbers.addNumbers(file.slice(0), password, { ...usual, ...wish }, async function () {})).arrayBuffer());
  }
  // Which of the six places have something in them, on each page. The number is this wide: "part" of the text size.
  async function placesTaken(file, points = 12, part = 0.6) {
    const { doc } = await Work.openPdf(file.slice(0));
    const pictures = await window.PdfPictures.openPictures(new Blob([file]));
    const seen = [];
    try {
      for (const [i, page] of doc.getPages().entries()) {
        const shape = Numbers.seePage(window.PDFLib, page), canvas = await pictures.draw(i + 1, 1000);
        seen.push(PLACES.filter(function (place) { return Numbers.isTaken(canvas, shape, Numbers.findSpot(shape, place, points, part)); }).join());
      }
    } finally { pictures.close(); }
    return seen;
  }
  // The text of a page, the way browsers copy it.
  async function textOf(file, number) {
    const { Lib, workerAddress } = await window.PdfPictures.loadLibrary();
    const worker = new Worker(workerAddress);
    await new Promise(function (done) { worker.onmessage = done; });
    const doc = await Lib.getDocument({ data: file.slice(), worker: new Lib.PDFWorker({ port: worker }) }).promise;
    const { items } = await (await doc.getPage(number)).getTextContent();
    worker.terminate();
    return items.map(function (item) { return item.str.trim(); }).filter(Boolean).join("|");
  }

  test("a number is written in six ways, with the digits of its language", function () {
    equal(Object.keys(Numbers.STYLES).map(function (style) { return Numbers.tellNumber(style, 10, 24); }),
      ["10", "10 / 24", "Page 10 of 24", "صفحة 10 من 24", "١٠", "صفحة ١٠ من ٢٤"]);
  });
  test("the first page with a number gets the first number, and pages between count too", function () {
    const count = function (pages, first) { return Array.from(Numbers.countOn(pages, first), function (pair) { return pair.join(":"); }).join(" "); };
    equal([count([1, 2, 3], 1), count([5, 2, 3, 2], 1), count([4], 0), count([], 1)], ["1:1 2:2 3:3", "2:1 3:2 5:4", "4:0", ""]);
  });
  test("a number keeps its place and size in proportion to the page", function () {
    const spot = function (width, height, place, points = 10, part = 0.5) {
      const { x, y, size } = Numbers.findSpot({ width, height }, place, points, part);
      return [x, y, size].map(function (value) { return Math.round(value * 10) / 10; });
    };
    equal([spot(595, 842, "bottom-left"), spot(595, 842, "bottom-center"), spot(595, 842, "top-right")], [[30, 30, 10], [295, 30, 10], [560, 804.9, 10]]);
    equal([spot(5950, 8420, "bottom-left"), spot(842, 595, "bottom-right")], [[300, 300, 100], [807, 30, 10]]); // a phone app's page, and a wide one
    equal(spot(297.5, 421, "bottom-left")[2], 7);                    // it can still be read on small pages
    equal(spot(100, 400, "bottom-center", 16, 20), [5, 5, 4.5]);     // a long text fits on a narrow page
  });
  test("the number is in its place on turned and cut pages, and nowhere else", async function () {
    const file = await makePdf([[300, 400], [300, 400], [400, 300], [300, 400], [300, 400], [300, 400]], function (doc, Lib) {
      const turn = function (i, angle) { doc.getPage(i).node.set(Lib.PDFName.of("Rotate"), Lib.PDFNumber.of(angle)); };
      [[1, 90], [2, 180], [3, -90], [4, 45]].forEach(function ([i, angle]) { turn(i, angle); });
      doc.getPage(5).setMediaBox(-50, 70, 500, 600);
      doc.getPage(5).setCropBox(20, 100, 900, 300); // larger than the paper
      turn(5, 270);
    });
    for (const place of PLACES) equal([place, ...await placesTaken(await addNumbers(file, { place }))], [place, ...Array(6).fill(place)]);
    equal(await placesTaken(await addNumbers(file, { pages: [2, 4] })), ["", "bottom-center", "", "bottom-center", "", ""]);
  });
  test("whatever a page does before, the number looks the same", async function () {
    const messes = [
      "0.1 0 0 0.1 90 90 cm",                                        // everything after it would be tiny
      "q q 5 0 0 5 0 0 cm 1 1 1 rg q",                               // left open
      "2 0 0 2 0 0 cm Q Q",                                          // closed too often
      "0 0 1 1 re W n",                                              // only a tiny part can be drawn on
      "BT 40 Tz 9 Tc 30 Ts 3 Tr",                                    // the text isn't closed
      "/OC /Hidden BDC q",                                           // in a layer that is hidden
      "/Clear gs ) ]",                                               // everything is see-through
    ];
    const file = await makePdf([...messes, "", ""].map(function () { return [300, 400]; }), function (doc, Lib) {
      const { context } = doc, name = Lib.PDFName.of;
      const layer = context.register(context.obj({ Type: "OCG", Name: Lib.PDFString.of("Hidden") }));
      doc.catalog.set(name("OCProperties"), context.obj({ OCGs: [layer], D: { OFF: [layer] } }));
      const shared = context.register(context.obj({ Properties: { Hidden: layer }, ExtGState: { Clear: { ca: 0, CA: 0 } } }));
      messes.forEach(function (mess, i) {
        doc.getPage(i).node.set(name("Resources"), shared);
        // Some programs cut the steps anywhere between two words.
        const parts = i % 2 ? [mess] : mess.split(/ (.*)/).filter(Boolean);
        doc.getPage(i).node.set(name("Contents"), context.obj(parts.map(function (part) { return context.register(context.stream(part)); })));
      });
      doc.getPage(messes.length).node.delete(name("Contents"));
      doc.getPage(messes.length + 1).node.delete(name("Resources"));
    });
    const made = await addNumbers(file);
    equal(await placesTaken(made), Array(messes.length + 2).fill("bottom-center"));

    // Everything is closed before the number starts, also for programs that are stricter than this one.
    const { doc } = await Work.openPdf(made.slice()), Lib = window.PDFLib, left = [];
    for (const page of doc.getPages()) {
      const streams = page.node.lookup(Lib.PDFName.of("Contents")).asArray().map(function (part) { return doc.context.lookup(part); });
      const open = { q: 0, BT: 0, BDC: 0 };
      Work.tools.readSteps(Work.tools.joinStreams(Lib, streams), function (step, values) {
        if (values[0] === "/Artifact") left.push(Object.values(open).join(""));
        if (step in open) open[step]++;
        const start = { Q: "q", ET: "BT", EMC: "BDC" }[step];
        if (start) open[start]--;
      });
      left.push(Object.values(open).join(""));
    }
    equal(left, Array(2 * (messes.length + 2)).fill("000"));
  });
  test("a step back that nothing belongs to still does nothing", async function () {
    // The square is only at the top right as long as the "Q" is ignored, as before.
    const file = await makePdf([[300, 300]], function (doc, Lib) {
      doc.getPage(0).node.set(Lib.PDFName.of("Contents"), doc.context.register(doc.context.stream("1 0 0 1 200 200 cm Q 0 0 80 80 re f")));
    });
    const looks = async function (bytes) { return (await lookAt(bytes, 1, [[0.8, 0.2], [0.1, 0.9]]))[2]; };
    equal([await looks(file), await looks(await addNumbers(file))], ["#.", "#."]);
  });
  test("the numbers are text that can be searched, once on each page, also in Arabic", async function () {
    const file = await makePdf([[300, 400], [300, 400]]);
    const seen = [];
    for (const style in Numbers.STYLES) seen.push(await textOf(await addNumbers(file, { style, first: 9 }), 2));
    equal(seen, ["10", "10 / 10", "Page 10 of 10", "صفحة 10 من 10", "١٠", "صفحة ١٠ من ١٠"]);
  });
  test("everything else in the PDF stays, and numbers can be added twice", async function () {
    const file = await makePdf([[300, 400], [300, 400]], async function (doc, Lib) {
      doc.setTitle("My title");
      await doc.attach(new Uint8Array([1, 2, 3]), "table.csv");
      doc.catalog.set(Lib.PDFName.of("StructTreeRoot"), doc.context.register(doc.context.obj({ Type: "StructTreeRoot" })));
    });
    const twice = await addNumbers(await addNumbers(file), { place: "top-left", style: "eastern" });
    const { doc, notes } = await Work.openPdf(twice.slice()), name = window.PDFLib.PDFName.of;
    equal([doc.getTitle(), notes, doc.catalog.has(name("StructTreeRoot")), doc.getPageCount()], ["My title", ["attachments"], true, 2]);
    equal([await placesTaken(twice, 12, 0.3), await textOf(twice, 2)], [["top-left,bottom-center", "top-left,bottom-center"], "2|٢"]);
    // The fonts of the first time keep their names.
    equal(doc.getPage(0).node.Resources().lookup(name("Font")).keys().length, 4);
  });
  test("passwords and signatures are treated as in the other tools", async function () {
    const open = await Work.openPdf(await addNumbers(await sample("locked.pdf"), {}, "abc"));
    equal([open.pages.length, open.notes], [6, []]);
    const signed = await Work.openPdf(await addNumbers(await sample("signed.pdf"))), name = window.PDFLib.PDFName.of;
    equal([signed.notes, String(signed.doc.getPage(0).node.Annots().lookup(0).get(name("Subtype")))], [[], "/Stamp"]);
    equal((await Work.openPdf(await addNumbers(await sample("form.pdf")))).doc.getForm().getTextField("name").getText(), "Sample One");
    equal(await codeOf(addNumbers(await sample("locked.pdf"), {}, "wrong")), "wrongPassword");
  });
  test("a plain background is free, whatever its color, and text or a line isn't", function () {
    const page = { width: 100, height: 100 }, spot = { x: 40, y: 10, width: 20, height: 10, size: 14 };
    const see = function (draw) {
      const canvas = Object.assign(document.createElement("canvas"), { width: 200, height: 200 }), pen = canvas.getContext("2d");
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, 200, 200);
      draw(pen);
      return Numbers.isTaken(canvas, page, spot);
    };
    const fill = function (color, ...box) { return function (pen) { pen.fillStyle = color; pen.fillRect(...box); }; };
    equal([see(function () {}), see(fill("#10243f", 0, 0, 200, 200)), see(fill("#000000", 0, 0, 200, 140))], [false, false, false]);
    equal([see(fill("#000000", 0, 170, 200, 2)), see(fill("#000000", 100, 0, 100, 200)), see(fill("#000000", 90, 165, 5, 8))], [true, true, true]);
    equal(see(function (pen) { for (let i = 0; i < 4000; i++) fill(i % 3 ? "#f4f4f4" : "#dddddd", i % 200, i % 197, 1, 1)(pen); }), false); // a scan
  });

  group("Writing a text across pages");

  const Water = window.WatermarkWork;
  const USUAL = { text: "COPY 8", pattern: "once", size: "medium", color: "gray", strength: "medium" };
  const allPages = function (count) { return Array.from({ length: count }, function (_, i) { return i + 1; }); };

  async function addWatermark(file, wish, password = "") {
    const { pages } = await Work.openPdf(file.slice(0), password);
    const made = await Water.addWatermark(file.slice(0), password, { ...USUAL, pages: allPages(pages.length), ...wish }, async function () {});
    return new Uint8Array(await made.arrayBuffer());
  }
  // Draws pages of a PDF, and gives their canvases.
  async function drawAll(file, longest = 400) {
    const pictures = await window.PdfPictures.openPictures(new Blob([file])), drawn = [];
    try {
      for (const number of allPages(pictures.count)) drawn.push(await pictures.draw(number, longest));
    } finally { pictures.close(); }
    return drawn;
  }
  function lightsOf(canvas) {
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    return Array.from({ length: data.length / 4 }, function (_, i) { return data[i * 4 + 3] ? (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3 : 255; });
  }
  // How many of a hundred pixels are clearly different. Edges are never drawn exactly the same.
  function differ(one, other, limit = 40) {
    const [a, b] = [one, other].map(lightsOf);
    return a.length === b.length ? a.filter(function (light, i) { return Math.abs(light - b[i]) > limit; }).length / a.length * 100 : 100;
  }
  function paper(width, height, draw) {
    const canvas = Object.assign(document.createElement("canvas"), { width, height }), pen = canvas.getContext("2d");
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, width, height);
    if (draw) draw(pen);
    return canvas;
  }
  // The box around everything that isn't white, in parts of the page: [left, top, right, bottom].
  function inkBox(canvas) {
    const xs = [], ys = [];
    lightsOf(canvas).forEach(function (light, i) { if (light < 245) { xs.push(i % canvas.width); ys.push(Math.floor(i / canvas.width)); } });
    const most = function (pick, list) { return list.reduce(function (a, b) { return pick(a, b); }, list[0]); };
    return [most(Math.min, xs) / canvas.width, most(Math.min, ys) / canvas.height, (most(Math.max, xs) + 1) / canvas.width, (most(Math.max, ys) + 1) / canvas.height];
  }

  test("the outline of a text looks like the text, in both directions and with holes in its letters", function () {
    for (const text of ["COPY B8%", "\u0633\u0631\u064a \u0644\u0644\u063a\u0627\u064a\u0629", "\u0646\u0633\u062e\u0629 ABC 26", "g\u00fc\u00a9 i;"]) {
      const { loops, left, right } = Water.traceText(text), size = 160;
      const traced = paper(1300, 320, function (pen) {
        pen.fillStyle = "#000000";
        pen.beginPath();
        for (const loop of loops) {
          loop.forEach(function ([x, y], i) { pen[i ? "lineTo" : "moveTo"](20 + (x - left) * size, 200 - y * size); });
          pen.closePath();
        }
        pen.fill("evenodd");
      });
      const drawn = paper(1300, 320, function (pen) {
        pen.fillStyle = "#000000";
        pen.font = '600 160px "Plex", system-ui, sans-serif';
        pen.direction = /^[a-zA-Z]/.test(text) ? "ltr" : "rtl";
        pen.textAlign = "left";
        pen.fillText(text, 20 - left * size, 200);
      });
      equal([text, differ(traced, drawn, 90) < 0.02, inkBox(drawn)[2] > 0.2, right > left], [text, true, true, true]);
    }
    equal(["O", "8", "I", "\u200b"].map(function (text) { return Water.traceText(text).loops.length; }), [2, 3, 1, 0]);
  });
  test("once: the text is in the middle and inside the page, and long texts get more lines", function () {
    const lines = [];
    for (const [width, height] of [[595, 842], [842, 595], [300, 300], [600, 9000], [9000, 700], [80, 60]]) {
      for (const text of ["COPY", "Only for the rental application, 26 December 2026", "\u0633\u0631\u064a"]) {
        const scale = 500 / Math.max(width, height), canvas = paper(Math.ceil(width * scale), Math.ceil(height * scale));
        Water.paintText(canvas, { width, height }, { ...USUAL, text, size: "large" });
        const [left, top, right, bottom] = inkBox(canvas), pixel = 1 / canvas.width + 1 / canvas.height;
        const isInside = left > 0 && top > 0 && right < 1 && bottom < 1, close = (text.length > 9 ? 0.2 : 0.06) + 2 * pixel; // lines aren't equally long
        equal([width, text, isInside, Math.abs(left + right - 1) < close, Math.abs(top + bottom - 1) < close], [width, text, true, true, true]);
        if (width === 595) lines.push(Water.placeText({ width, height }, { ...USUAL, text }).spots.length);
      }
    }
    equal(lines, [1, 3, 1]);
    const sizes = ["small", "medium", "large"].map(function (size) { return Water.placeText({ width: 595, height: 842 }, { ...USUAL, size }).size; });
    equal(sizes.map(function (size) { return Math.round(size / sizes[2] * 100); }), [50, 75, 100]);
    // It goes from corner to corner, but not steeper than 60 degrees and not flatter than 30.
    const slope = function (width, height) { const { cos, sin } = Water.placeText({ width, height }, USUAL); return Math.round(Math.atan2(sin, cos) * 180 / Math.PI); };
    equal([slope(400, 400), slope(595, 842), slope(600, 9000), slope(9000, 600)], [45, 55, 60, 30]);
    // The words stay in order, and every one is there.
    equal(Water.placeText({ width: 595, height: 842 }, { ...USUAL, text: " a  bb ccc dddd eeeee ffffff ggggggg " }).spots.map(function (spot) { return spot.text; }).join(" "), "a bb ccc dddd eeeee ffffff ggggggg");
    equal([Water.placeText({ width: 595, height: 842 }, { ...USUAL, text: " " }).spots, Water.placeText({ width: 595, height: 842 }, { ...USUAL, text: "x ".repeat(50) }).spots.length], [[], 4]);
  });
  test("repeated: the text is all over the page, whole at least once, and never too often", function () {
    for (const [width, height] of [[595, 842], [842, 595], [600, 9000], [9000, 700], [80, 60]]) {
      for (const text of ["COPY", "Only for the rental application at Example Street 5, together with the contract of 26 December 2026"]) {
        const { size, cos, sin, spots } = Water.placeText({ width, height }, { ...USUAL, text, pattern: "repeated" }), { left, right } = Water.traceText(text);
        const whole = spots.filter(function ({ x, y }) {
          return [left, right].every(function (at) { const [a, b] = [x + at * size * cos, y + at * size * sin]; return a > 0 && a < width && b > 0 && b < height; });
        });
        // Every part of the page has some of it.
        const canvas = paper(Math.max(8, Math.round(width / 4)), Math.max(8, Math.round(height / 4)));
        Water.paintText(canvas, { width, height }, { ...USUAL, text, pattern: "repeated", strength: "strong" });
        const [a, b, c, d] = inkBox(canvas);
        equal([width, text, whole.length > 0, a < 0.12, b < 0.12, c > 0.88, d > 0.88], [width, text, true, true, true, true, true]);
      }
    }
    const count = Water.placeText({ width: 400, height: 14400 }, { ...USUAL, text: "COPY", pattern: "repeated", size: "small" }).spots.length;
    equal([count > 1500, count < 3500], [true, true]);
  });
  test("the PDF looks like the preview, on turned, cut and messy pages, and only on the chosen ones", async function () {
    const messes = ["0.1 0 0 0.1 90 90 cm", "q q 5 0 0 5 0 0 cm q", "0 0 1 1 re W n", "BT 40 Tz 3 Tr", "/OC /Hidden BDC q", "/Clear gs ) ]"];
    const sizes = [[300, 400], [300, 400], [400, 300], [300, 400], [300, 400], ...messes.map(function () { return [300, 400]; })];
    const file = await makePdf(sizes, function (doc, Lib) {
      const { context } = doc, name = Lib.PDFName.of;
      doc.getPages().forEach(function (page) { page.drawRectangle({ x: 40, y: 250, width: 200, height: 60 }); });
      [[1, 90], [2, 180], [3, -90]].forEach(function ([i, angle]) { doc.getPage(i).node.set(name("Rotate"), Lib.PDFNumber.of(angle)); });
      doc.getPage(4).setMediaBox(-50, 70, 500, 600);
      doc.getPage(4).setCropBox(20, 100, 900, 300);
      const layer = context.register(context.obj({ Type: "OCG", Name: Lib.PDFString.of("Hidden") }));
      doc.catalog.set(name("OCProperties"), context.obj({ OCGs: [layer], D: { OFF: [layer] } }));
      messes.forEach(function (mess, i) {
        const page = doc.getPage(5 + i);
        page.node.set(name("Resources"), context.obj({ Properties: { Hidden: layer }, ExtGState: { Clear: { ca: 0, CA: 0 } } }));
        page.node.set(name("Contents"), context.register(context.stream("0 g 40 250 200 60 re f " + mess)));
      });
    });
    const shapes = (await Work.openPdf(file.slice())).doc.getPages().map(function (page) { return Numbers.seePage(window.PDFLib, page); });
    for (const wish of [{ text: "COPY 8" }, { text: "\u0646\u0633\u062e\u0629 ABC", pattern: "repeated", size: "large", color: "red", strength: "strong" }]) {
      const expected = await drawAll(file), pages = allPages(sizes.length).filter(function (page) { return page !== 2; });
      for (const page of pages) Water.paintText(expected[page - 1], shapes[page - 1], { ...USUAL, ...wish });
      const clean = await drawAll(file), made = await drawAll(await addWatermark(file, { ...wish, pages }));
      equal(made.map(function (canvas, i) { return differ(canvas, expected[i]) < 0.7; }), sizes.map(function () { return true; }));
      equal(made.map(function (canvas, i) { return differ(canvas, clean[i], 15) > 1.5; }), sizes.map(function (_, i) { return i !== 1; }));
    }
  });
  test("what is under the text shines through, on white and on black", async function () {
    // A page that is black on the left. The same text is on both halves.
    const file = await makePdf([[400, 400]], function (doc) { doc.getPage(0).drawRectangle({ x: 0, y: 0, width: 200, height: 400 }); });
    const lights = [];
    for (const strength of ["light", "medium", "strong"]) {
      const [canvas] = await drawAll(await addWatermark(file, { text: "\u2588".repeat(6), strength, size: "large" })), all = lightsOf(canvas);
      lights.push(all[200 * 400 + 180], all[200 * 400 + 220]);
    }
    const [dark, white] = [0, 1].map(function (side) { return [0, 2, 4].map(function (i) { return lights[i + side]; }); });
    equal([dark[0] > 12, dark[1] > dark[0] + 8, dark[2] > dark[1] + 8, white[0] < 243, white[1] < white[0] - 8, white[2] < white[1] - 8, white[2] > dark[2] + 60], Array(7).fill(true));
  });
  test("the text also lies on stamps and pictures that were put on a page later", async function () {
    const file = await makePdf([[400, 300], [300, 400], [300, 400], [300, 400]], function (doc, Lib) {
      const { context } = doc, name = Lib.PDFName.of;
      const looks = context.register(context.stream("0.9 0.9 0.6 rg 0 0 300 400 re f", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 300, 400] }));
      const put = function (i, item) { doc.getPage(i).node.set(name("Annots"), context.obj([context.register(context.obj({ Type: "Annot", Rect: [0, 0, 300, 400], AP: { N: looks }, ...item }))])); };
      put(0, { Subtype: "Stamp", F: 4 });
      doc.getPage(0).setMediaBox(0, 0, 300, 400);
      doc.getPage(0).node.set(name("Rotate"), Lib.PDFNumber.of(90));
      put(1, { Subtype: "Stamp", F: 2 }); // it's hidden
      const nothing = context.register(context.stream("", { Type: "XObject", Subtype: "Form", BBox: [0, 0, 300, 400] }));
      put(2, { Subtype: "Link", AP: { N: nothing } });
    });
    const made = await addWatermark(file, { strength: "strong" }), [clean, drawn] = [await drawAll(file), await drawAll(made)];
    const { doc } = await Work.openPdf(made.slice()), shapes = doc.getPages().map(function (page) { return Numbers.seePage(window.PDFLib, page); });
    clean.forEach(function (canvas, i) { Water.paintText(canvas, shapes[i], { ...USUAL, strength: "strong" }); });
    equal(drawn.map(function (canvas, i) { return differ(canvas, clean[i]) < 0.7; }), [true, true, true, true]);
    equal(doc.getPages().map(function (page) { return page.node.Annots()?.size() || 0; }), [2, 1, 1, 0]); // only the first page needs it
    // A second one comes on top of the first.
    const twice = await drawAll(await addWatermark(made, { text: "XX", color: "red" }));
    equal(differ(twice[0], drawn[0], 15) > 1, true);
  });
  test("the text is in the PDF once, and pages of the same size share everything", async function () {
    const file = await makePdf([...Array(40).fill([595, 842]), [842, 595]], function (doc) { for (const page of doc.getPages()) page.drawRectangle({ x: 9, y: 9, width: 9, height: 9 }); });
    const made = await addWatermark(file, { text: "Only for the rental application", pattern: "repeated" });
    const { doc } = await Work.openPdf(made.slice()), Lib = window.PDFLib, name = Lib.PDFName.of;
    const outlines = doc.context.enumerateIndirectObjects().filter(function ([, thing]) { return thing instanceof Lib.PDFRawStream && thing.dict.get(name("Subtype")) === name("Form"); });
    const last = new Set(doc.getPages().map(function (page) { return String(page.node.lookup(name("Contents")).asArray().pop()); }));
    equal([outlines.length, last.size, made.length - file.length < 25000, await textOf(made, 1)], [1, 2, true, ""]);
  });
  test("everything else in the PDF stays, and a second watermark can be added", async function () {
    const file = await makePdf([[300, 400], [300, 400]], async function (doc, Lib) {
      doc.setTitle("My title");
      await doc.attach(new Uint8Array([1, 2, 3]), "table.csv");
      doc.catalog.set(Lib.PDFName.of("StructTreeRoot"), doc.context.register(doc.context.obj({ Type: "StructTreeRoot" })));
      doc.getPage(1).node.set(Lib.PDFName.of("Group"), doc.context.obj({ S: "Transparency", CS: "DeviceCMYK" }));
    });
    const once = await addWatermark(file), twice = await addWatermark(once, { text: "XX", pattern: "repeated" });
    const { doc, notes } = await Work.openPdf(twice.slice()), name = window.PDFLib.PDFName.of;
    equal([doc.getTitle(), notes, doc.catalog.has(name("StructTreeRoot")), doc.getPageCount()], ["My title", ["attachments"], true, 2]);
    // How the colors of a page are mixed is only said where nothing said it before.
    equal(doc.getPages().map(function (page) { return String(page.node.lookup(name("Group")).get(name("CS"))); }), ["/DeviceRGB", "/DeviceCMYK"]);
    const [one, two] = [await drawAll(once), await drawAll(twice)], both = paper(300, 400);
    both.getContext("2d").drawImage((await drawAll(once))[0], 0, 0);
    Water.paintText(both, { width: 300, height: 400 }, { ...USUAL, text: "XX", pattern: "repeated" });
    equal([differ(one[0], two[0], 15) > 1, differ(both, two[0]) < 0.7], [true, true]); // both can be seen
  });
  test("passwords and signatures are treated as in the other tools", async function () {
    const open = await Work.openPdf(await addWatermark(await sample("locked.pdf"), {}, "abc"));
    equal([open.pages.length, open.notes], [6, []]);
    const signed = await Work.openPdf(await addWatermark(await sample("signed.pdf"))), name = window.PDFLib.PDFName.of;
    equal([signed.notes, String(signed.doc.getPage(0).node.Annots().lookup(0).get(name("Subtype")))], [[], "/Stamp"]);
    equal((await Work.openPdf(await addWatermark(await sample("form.pdf")))).doc.getForm().getTextField("name").getText(), "Sample One");
    equal(await codeOf(addWatermark(await sample("locked.pdf"), {}, "wrong")), "wrongPassword");
  });
  test("pages become images of the same size and look, with nothing else in the PDF", async function () {
    const file = await makePdf([[300, 400], [595, 842], [500, 200]], async function (doc, Lib) {
      doc.setTitle("My title");
      await doc.attach(new Uint8Array([1, 2, 3]), "table.csv");
      const font = await doc.embedFont(Lib.StandardFonts.HelveticaBold);
      for (const page of doc.getPages()) page.drawText("Secret", { x: 40, y: 100, size: 60, font });
      doc.getPage(0).node.set(Lib.PDFName.of("Rotate"), Lib.PDFNumber.of(90));
    });
    const marked = await addWatermark(file), steps = [];
    const { pdf, lacksText } = await Water.turnIntoImages(new Blob([marked]), 3, async function (n, total) { steps.push(n + "/" + total); });
    const made = new Uint8Array(await pdf.arrayBuffer()), open = await Work.openPdf(made.slice());
    // A page that takes long is told more than once.
    equal([Array.from(new Set(steps)), lacksText, open.notes, open.doc.getTitle() || ""], [["1/3", "2/3", "3/3"], false, [], ""]);
    equal([open.pages.map(round), await textOf(marked, 1), await textOf(made, 1)], [[[400, 300], [595, 842], [500, 200]], "Secret", ""]);
    const [one, other] = [await drawAll(marked), await drawAll(made)];
    equal(one.map(function (canvas, i) { return differ(canvas, other[i], 60) < 1; }), [true, true, true]);
    // 200 pixels for each inch of A4, and not more than 300 on small pages.
    const Lib = window.PDFLib, name = Lib.PDFName.of;
    const wide = open.doc.context.enumerateIndirectObjects().filter(function ([, thing]) { return thing instanceof Lib.PDFRawStream && thing.dict.get(name("Subtype")) === name("Image"); })
      .map(function ([, thing]) { return thing.dict.get(name("Width")).asNumber(); });
    equal(wide, [1667, 1654, 2083]);

    const usual = window.PdfPictures.openPictures;
    try {
      window.PdfPictures.openPictures = async function (...values) { return { ...await usual(...values), lacksText: function () { return true; } }; };
      equal((await Water.turnIntoImages(new Blob([marked]), 3, async function () {})).lacksText, true);
    } finally { window.PdfPictures.openPictures = usual; }
  });

  group("Locking a PDF with a password");

  const Lock = window.PasswordWork;
  const lockIt = async function (file, password = "abc", old = "") {
    return new Uint8Array(await (await Lock.setPassword(file.slice(0), old, password, async function () {})).arrayBuffer());
  };
  const asText = function (bytes) { return new TextDecoder("latin1").decode(bytes); };
  // Two pages with a title, a photo-like image with its colors in its description, a note, an attached file and a bookmark.
  const makeSecret = function () {
    return makePdf([[300, 400], [400, 300]], async function (doc, Lib) {
      const { context } = doc, name = Lib.PDFName.of, text = Lib.PDFString.of;
      doc.setTitle("SECRET title");
      await doc.attach(new TextEncoder().encode("SECRET data"), "SECRET.csv", { creationDate: new Date(0) });
      const image = context.stream(new Uint8Array([0, 1, 1, 0]), { Type: "XObject", Subtype: "Image", Width: 2, Height: 2, BitsPerComponent: 8 });
      image.dict.set(name("ColorSpace"), context.obj(["Indexed", "DeviceRGB", 1, Lib.PDFHexString.of("0000c0ffd000")]));
      const [first] = doc.getPages();
      first.node.set(name("Resources"), context.obj({ XObject: { Image: context.register(image) } }));
      first.node.set(name("Contents"), context.register(context.stream("q 200 0 0 200 50 100 cm /Image Do Q % SECRET step")));
      first.node.set(name("Annots"), context.obj([context.register(context.obj({ Type: "Annot", Subtype: "Text", Rect: [5, 5, 20, 20], Contents: text("SECRET note") }))]));
      const mark = context.register(context.obj({ Title: text("SECRET mark"), Dest: [first.ref, "Fit"] }));
      const marks = context.register(context.obj({ Type: "Outlines", First: mark, Last: mark, Count: 1 }));
      context.lookup(mark).set(name("Parent"), marks);
      doc.catalog.set(name("Outlines"), marks);
    });
  };

  test("a locked PDF opens with its password, and in no other way", async function () {
    const locked = await lockIt(await sample("links.pdf")), pages = (await Work.openPdf(await sample("links.pdf"))).pages;
    equal([await codeOf(Work.openPdf(locked)), await codeOf(Work.openPdf(locked, "ABC")), await codeOf(Work.openPdf(locked, "abc "))], ["locked", "wrongPassword", "wrongPassword"]);
    equal((await Work.openPdf(locked, "abc")).pages, pages);
    // The same with the other library.
    const count = async function (password) {
      try {
        const pictures = await window.PdfPictures.openPictures(new Blob([locked]), password);
        pictures.close();
        return pictures.count;
      } catch (error) { return error.name; }
    };
    equal([await count(""), await count("ABC"), await count("abc")], ["PasswordException", "PasswordException", pages.length]);
  });
  test("nothing in a locked PDF can be read without the password", async function () {
    const file = await makeSecret(), locked = await lockIt(file), text = asText(locked);
    equal([asText(file).includes("SECRET"), text.includes("SECRET")], [true, false]);
    // Texts in the open could only be between ( and ), or in < and > as numbers. Those are all encrypted: 16 random bytes, and blocks of 16.
    const outside = text.replace(/stream\n[^]*?\nendstream/g, "");
    const short = Array.from(outside.matchAll(/<([0-9a-fA-F]*)>/g), function ([, hex]) { return hex.length / 2; }).filter(function (size) { return size < 32 || size % 16; });
    equal([/\((?!\))/.test(outside), short], [false, [16, 16, 16]]); // what is allowed, and the two numbers of the file itself
    // Every text starts with other random bytes, or equal texts would look equal.
    const starts = Array.from(outside.matchAll(/<([0-9a-fA-F]{64,})>/g), function ([, hex]) { return hex.slice(0, 32); });
    equal([starts.length > 1, new Set(starts).size], [true, starts.length]);
    // What is packed can only be unpacked with the password, apart from the list of places.
    let readable = 0;
    for (const { index, 1: data } of text.matchAll(/stream\n([^]*?)\nendstream/g)) {
      const from = index + "stream\n".length;
      if ((await window.ImageWork.tools.inflateAll(locked.subarray(from, from + data.length))).length) readable++;
    }
    equal(readable, 1);
    // The same PDF never looks the same twice.
    equal(asText(await lockIt(file)) === text, false);
  });
  test("everything in the PDF is still there, also colors that are in the description of an image", async function () {
    const file = await makeSecret(), locked = await lockIt(file), again = await Work.openPdf(locked, "abc"), { doc } = again;
    const details = window.PdfDetails.readDetails(doc), name = window.PDFLib.PDFName.of;
    equal([again.notes, details.fields.title.value, details.files], [["protected", "attachments"], "SECRET title", [{ name: "SECRET.csv", size: 11 }]]);
    equal(doc.catalog.lookup(name("Outlines")).lookup(name("First")).lookup(name("Title")).decodeText(), "SECRET mark");
    equal(doc.getPage(0).node.Annots().lookup(0).lookup(name("Contents")).decodeText(), "SECRET note");
    const pictures = await window.PdfPictures.openPictures(new Blob([locked]), "abc"), [before] = await drawAll(file);
    const drawn = await pictures.draw(1, 400);
    pictures.close();
    const [red, green, blue] = drawn.getContext("2d").getImageData(100, 150, 1, 1).data; // Brave changes the numbers a little
    equal([differ(drawn, before, 5), red < 5, green < 5, Math.abs(blue - 192) < 5], [0, true, true, true]);
    equal((await Work.openPdf(await lockIt(await sample("form.pdf")), "abc")).doc.getForm().getTextField("name").getText(), "Sample One");
  });
  test("large PDFs, and PDFs with unusual numbers, are written right", async function () {
    const many = await lockIt(await makePdf(Array(350).fill([200, 300]), function (doc, Lib) {
      doc.getPages().forEach(function (page, i) { page.node.set(Lib.PDFName.of("Note"), doc.context.register(Lib.PDFString.of("page " + (i + 1)))); });
    }));
    const { doc } = await Work.openPdf(many, "abc"), name = window.PDFLib.PDFName.of;
    equal(doc.getPages().filter(function (page, i) { return page.node.lookup(name("Note")).decodeText() !== "page " + (i + 1); }).length, 0);
    // Numbers with a second part above 0, and holes between them.
    const parts = ["1 0 obj\n<< /Type /Catalog /Pages 7 3 R /Lang (en) >>\nendobj\n", "7 3 obj\n<< /Type /Pages /Count 1 /Kids [90 2 R] >>\nendobj\n",
      "90 2 obj\n<< /Type /Page /Parent 7 3 R /MediaBox [0 0 100 100] /Note (here) >>\nendobj\n"];
    const odd = await lockIt(new TextEncoder().encode("%PDF-1.4\n" + parts.join("") + "trailer\n<< /Size 91 /Root 1 0 R >>\n%%EOF\n"));
    const open = (await Work.openPdf(odd, "abc")).doc;
    equal([open.catalog.lookup(name("Lang")).decodeText(), open.getPage(0).node.lookup(name("Note")).decodeText()], ["en", "here"]);
    // The list at the end must say where each object is. Many programs search the file themselves when it's wrong, but not all.
    const text = asText(odd), numbers = text.match(/\/Index \[ ([\d ]+) \]/)[1].split(" ").map(Number), from = text.lastIndexOf("stream\n", text.lastIndexOf("endstream") - 1) + "stream\n".length;
    const list = new DataView((await window.ImageWork.tools.inflateAll(odd.subarray(from, text.lastIndexOf("\nendstream")))).buffer), wrong = [], seen = [];
    for (let i = 0, at = 0; i < numbers.length; i += 2) {
      for (let number = numbers[i]; number < numbers[i] + numbers[i + 1]; number++, at += 7) {
        const [kind, place, second] = [list.getUint8(at), list.getUint32(at + 1), list.getUint16(at + 5)];
        seen.push(number);
        if (kind === 1 && !text.startsWith(number + " " + second + " obj", place)) wrong.push(number);
      }
    }
    equal([seen.slice(0, 4), wrong], [[0, 1, 7, 90], []]);
  });
  test("a password can be changed or taken off, and there are no limits afterwards", async function () {
    const old = await sample("locked.pdf"), changed = await lockIt(old, "new one", "abc"), open = await lockIt(old, "", "abc");
    equal([await codeOf(Work.openPdf(changed, "abc")), (await Work.openPdf(changed, "new one")).pages.length], ["wrongPassword", 6]);
    const { pages, notes } = await Work.openPdf(open);
    equal([pages.length, notes], [6, []]);
    equal(/\/P -4\b/.test(asText(changed)), true); // everything is allowed
    equal(await codeOf(lockIt(old, "new one", "wrong")), "wrongPassword");
  });
  test("a signature or a mark for archives doesn't get in the way", async function () {
    const signed = await Work.openPdf(await lockIt(await sample("signed.pdf")), "abc");
    equal(signed.notes, ["protected"]);
    const archive = await makePdf([[100, 100]], function (doc, Lib) {
      const xmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:part="2" pdfaid:conformance="B"/></rdf:RDF></x:xmpmeta>';
      doc.catalog.set(Lib.PDFName.of("Metadata"), doc.context.register(doc.context.stream(xmp, { Type: "Metadata", Subtype: "XML" })));
    });
    equal(window.PdfDetails.readMarks((await Work.openPdf(archive)).doc), ["archive"]);
    const { doc } = await Work.openPdf(await lockIt(archive), "abc");
    equal(window.PdfDetails.readMarks(doc), []);
  });
  test("passwords in every language work, also when they are typed or copied in another way", async function () {
    const file = await makePdf([[100, 100]]), arabic = "\u0643\u0644\u0645\u0629 \u0633\u0631 \u0662\u0660\u0662\u0666";
    for (const [set, ...typed] of [[arabic, arabic, "\u2067" + arabic + "\u2069"], ["caf\u00e9 \u20ac", "caf\u00e9 \u20ac", "cafe\u0301\u00a0\u20ac"], ["cafe\u0301", "caf\u00e9"], ["(a\\b)<c>%/", "(a\\b)<c>%/"], ["x".repeat(200), "x".repeat(200)]]) {
      const locked = await lockIt(file, set);
      for (const password of typed) equal((await Work.openPdf(locked, password)).pages.length, 1);
      equal(await codeOf(Work.openPdf(locked, set.slice(1))), set.length === 200 ? "no error" : "wrongPassword"); // only the first 127 bytes count in a PDF
    }
    equal(Work.plainPassword("a\u00adb\u200c\u200fc\u3000d\ufb01\ufeff"), "abc dfi");
    // What is given back is the one that works, because the other library needs it too.
    equal((await Work.openPdf(await lockIt(file, "cafe\u0301"), "cafe\u0301")).password, "caf\u00e9");
  });
  test("a password that is easy to guess is noticed", function () {
    const weak = ["", "abc", "123456789012", "aaaaaaaaaaaaaaaa", "abcdefghijklmnop", "qwertyuiop", "Rent2026",
      "Ramadan2026", "fatima 1990!", "P@ssw0rd2026", "HusseinTariq1985", "Elephant12345678", "Elephant52839417", "!!!!!!!!!!!!!!!!", "11112222333344445555", "Khadija25121990", "1qaz2wsx3edc4rfv", "\u0631\u0645\u0636\u0627\u0646 \u0643\u0631\u064a\u0645 \u0662\u0660\u0662\u0666", "\u0633\u0631\u064a \u062c\u062f\u0627"];
    const good = ["k7mq-2xhd-9fwt-p4ra", "my landlord has a red bike", "\u0635\u0627\u062d\u0628 \u0627\u0644\u0628\u064a\u062a \u0639\u0646\u062f\u0647 \u062f\u0631\u0627\u062c\u0629", "x9$Lq2!vTz", "correct horse battery staple", "xkqvtnwrzphd", "hT8vQzLmPw3x"];
    equal([weak.filter(function (password) { return !Lock.isWeak(password); }), good.filter(Lock.isWeak)], [[], []]);
  });
  test("suggested passwords are all different, easy to read, and use every letter equally", function () {
    const made = Array.from({ length: 2000 }, Lock.suggest), counts = {};
    equal([new Set(made).size, made.filter(function (one) { return !/^([a-hjkmnp-z2-9]{4}-){3}[a-hjkmnp-z2-9]{4}$/.test(one) || Lock.isWeak(one); })], [2000, []]);
    for (const letter of made.join("").replaceAll("-", "")) counts[letter] = (counts[letter] || 0) + 1;
    const all = Object.values(counts); // about 1032 each
    equal([all.length, Math.min(...all) > 850, Math.max(...all) < 1220], [31, true, true]);
    // Without care, the first eight would come more often: 9000 times together instead of 8258.
    const early = Array.from("abcdefgh").reduce(function (sum, letter) { return sum + counts[letter]; }, 0);
    equal([early > 7800, early < 8700], [true, true]);
  });
  test("it also works without the browser's own encryption", async function () {
    const file = await makeSecret(), real = Object.getOwnPropertyDescriptor(Crypto.prototype, "subtle");
    Object.defineProperty(Crypto.prototype, "subtle", { configurable: true, get: function () { return undefined; } });
    try {
      const locked = await lockIt(file), { doc } = await Work.openPdf(locked, "abc");
      equal([asText(locked).includes("SECRET"), window.PdfDetails.readDetails(doc).fields.title.value], [false, "SECRET title"]);
    } finally { Object.defineProperty(Crypto.prototype, "subtle", real); }
  });
  test("a new PDF that isn't locked right is never given out", async function () {
    const file = await makePdf([[100, 100], [100, 100]]), { openPictures } = window.PdfPictures;
    const answer = async function (open) {
      window.PdfPictures.openPictures = open;
      try { return await codeOf(lockIt(file)); } finally { window.PdfPictures.openPictures = openPictures; }
    };
    equal(await answer(async function () { return { count: 2, close: function () {} }; }), "notLocked"); // it opens for everyone
    const closed = Object.assign(new Error(), { name: "PasswordException" });
    equal(await answer(async function () { throw closed; }), "notLocked");
    equal(await answer(async function (pdf, password) { if (!password) throw closed; return { count: 1, close: function () {} }; }), "notLocked");
    equal(await answer(async function () { throw new Error("too old"); }), "no error"); // then the first library checks it
  });

  group("Making a PDF of images");

  const round = function (place) { return Object.values(place).map(Math.round); };

  test("the picture is as large as the page allows, and wide ones get a wide page", function () {
    const photo = { width: 4000, height: 3000, turns: 0 };
    equal(round(Images.placeImage(photo, "a4")), [842, 595, 794, 595]);
    equal(round(Images.placeImage({ ...photo, turns: 3 }, "a4")), [595, 842, 595, 794]);
    equal(round(Images.placeImage(photo, "letter")), [792, 612, 792, 594]);
  });
  test("a small picture isn't blown up", function () {
    equal(round(Images.placeImage({ width: 200, height: 100, turns: 0 }, "a4")), [842, 595, 200, 100]);
  });
  test("a page can have the shape of its picture, also for very long ones", function () {
    const place = function (width, height) { return round(Images.placeImage({ width, height, turns: 0 }, "image")); };
    equal([place(3000, 4000), place(200, 100), place(1080, 10800), place(100, 90000), place(1, 1)],
      [[595, 794, 595, 794], [200, 100, 200, 100], [595, 5953, 595, 5953], [16, 14400, 16, 14400], [3, 3, 1, 1]]);
  });
  test("the PDF has one page for each image, in order, and says nothing about its maker", async function () {
    const images = [await openSample("photo.jpg"), await openSample("interlaced.png"), await openSample("photo.jpg")];
    const bytes = await Images.makeImagePdf(images, "image").arrayBuffer();
    const { doc, pages, notes } = await Work.openPdf(bytes);
    equal([pages, notes], [[{ width: 24, height: 32 }, { width: 9, height: 11 }, { width: 24, height: 32 }], []]);
    equal([doc.context.trailerInfo.Info === undefined, doc.catalog.has(window.PDFLib.PDFName.of("Metadata"))], [true, false]);
    const text = new TextDecoder("latin1").decode(bytes);
    equal([text.includes("/DCTDecode"), text.includes("/ICCBased"), text.includes("Secret")], [true, true, false]);
  });
  test("pictures are turned and mirrored the way their orientation says", async function () {
    // Where the stored top left and top right corners must come out, for the orientations 1 to 8.
    const image = await openSample("photo.jpg");
    const corners = [];
    for (const [turns, mirrored] of [[0, false], [0, true], [2, false], [2, true], [3, true], [1, false], [1, true], [3, false]]) {
      const pdf = await Images.makeImagePdf([{ ...image, turns, mirrored }], "image").text();
      const [a, b, c, d, e, f] = pdf.match(/q ([-\d. ]+) cm/)[1].split(" ").map(Number);
      const height = Number(pdf.match(/MediaBox \[0 0 \S+ (\S+)\]/)[1]);
      const at = function (x, y) {
        return (d * y + b * x + f === height ? "top" : "bottom") + (a * x + c * y + e === 0 ? "Left" : "Right");
      };
      corners.push(at(0, 1) + " " + at(1, 1));
    }
    equal(corners, ["topLeft topRight", "topRight topLeft", "bottomRight bottomLeft", "bottomLeft bottomRight",
      "topLeft bottomLeft", "topRight bottomRight", "bottomRight topRight", "bottomLeft topLeft"]);
  });

  group("The page strip");

  test("short files are drawn whole", function () {
    equal(App.shared.planStrip([1, 12]), [{ start: 1, skipped: 0, end: 0 }, { start: 12, skipped: 0, end: 0 }]);
  });
  test("a long file shows its first and last pages, and how many are left out", function () {
    equal(App.shared.planStrip([100]), [{ start: 10, skipped: 89, end: 1 }]);
  });
  test("many files share the room, and no page is lost from the count", function () {
    const counts = [100, 2, 50, 9, 30, 4, 7, 13];
    const plans = App.shared.planStrip(counts);
    equal(plans.map(function (p) { return p.start + p.skipped + p.end; }), counts);
    const sheets = plans.reduce(function (sum, p) { return sum + p.start + p.end + (p.skipped ? 1 : 0); }, 0);
    equal(sheets <= 48, true);
  });

  // Opens a tool in English, and gives helpers to use it like a person would.
  async function openTool(tool) {
    const app = await openApp("#" + tool);
    const doc = app.document;
    if (doc.documentElement.lang !== "en") doc.getElementById("lang-switch").click();
    // Keep the test from saving files on the tester's computer.
    doc.addEventListener("click", function (event) {
      if (event.target.closest("a[download]")) event.preventDefault();
    }, true);
    const all = function (selector) {
      return Array.from(doc.querySelectorAll(selector)).filter(function (el) { return el.closest('[data-tool="' + tool + '"]'); });
    };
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
        // File details looks at the files before it opens them.
        const sort = app.Toolbox.sortDetails;
        let sorting = null;
        app.Toolbox.sortDetails = function (...values) { return sorting = sort(...values); };
        const input = doc.getElementById(tool + "-input");
        input.files = chosen.files;
        input.dispatchEvent(new app.Event("change"));
        app.Toolbox.sortDetails = sort;
        await sorting;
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

  group("The Merge screen");

  test("it starts with one button, and offers merging from two files on", async function () {
    const page = await openTool("merge");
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
    const page = await openTool("merge");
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
    const page = await openTool("merge");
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
    const page = await openTool("merge");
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
    const page = await openTool("merge");
    try {
      await page.add(["photo.jpg", "not a pdf"], ["a.pdf", await makePdf([[100, 200]])]);
      equal([page.texts(".file-name"), page.texts("#merge-problems li")],
        [["a.pdf"], ["photo.jpg wasn't added, because it isn't a PDF."]]);
    } finally { page.close(); }
  });
  test("the files stay when the language changes, and nothing is wider than 320 px", async function () {
    const page = await openTool("merge");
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

  group("The Split screen");

  // Types into the field like a person, who then leaves it if "leave" is given.
  function typePages(page, text, leave) {
    const field = page.find("#split-pages");
    field.value = text;
    field.dispatchEvent(new page.app.Event("input"));
    if (leave) field.dispatchEvent(new page.app.Event("change"));
  }
  const numbered = function (count) { return Array.from({ length: count }, function (_, i) { return [101 + i, 200]; }); };
  async function finished(page) {
    page.find("#split-go").click();
    // The first ZIP downloads its library, which takes a while on a slow connection.
    await until("the result", function () { return page.find("#split-status a"); }, 20);
    const link = page.find("#split-status a");
    return { name: link.download, bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }

  test("it starts with one button, and shows the file before any page is chosen", async function () {
    const page = await openTool("split");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#split-empty").hidden, page.find("#split-file").hidden], [["Choose a PDF"], false, true]);
      await page.add(["a.pdf", await makePdf(numbered(24))]);
      equal([shown(), page.find("#split-empty").hidden], [["Split and download", "Choose another PDF"], true]);
      equal([page.texts(".caption"), page.all(".group.plain").length], [["pages 1–24"], 1]);
    } finally { page.close(); }
  });
  test("the strip follows the typed pages, as one PDF or as several", async function () {
    const page = await openTool("split");
    try {
      await page.add(["a.pdf", await makePdf(numbered(24))]);
      typePages(page, "1-3, 5, 2");
      equal([page.texts(".caption"), page.texts("#split-sum")],
        [["pages 1–3", "page 5"], ["The new PDF will have 4 pages. Pages you typed twice are in it once."]]);
      page.find('#split-into [value="ranges"]').click();
      equal([page.texts(".caption"), page.texts("#split-sum")],
        [["1 pages 1–3", "2 page 5", "3 page 2"], ["You'll get 3 PDFs in one ZIP file."]]);
      typePages(page, "1 2 3 4 5 6 7 8 9 10 11-14 15");
      equal(page.texts(".caption").slice(-3), ["6 page 6", "5 more page ranges", "12 page 15"]);
      equal(page.texts(".skipped"), ["+8"]);
    } finally { page.close(); }
  });
  test("a finished PDF can be shared, but only where the device can do that", async function () {
    const page = await openTool("split");
    const { navigator } = page.app, shared = [], put = function (name, value) { Object.defineProperty(navigator, name, { value, configurable: true }); };
    const button = function () { return page.find("#split-status button"); };
    let failure = null;
    try {
      put("canShare", undefined);
      await page.add(["a.pdf", await makePdf(numbered(4))]);
      typePages(page, "2-3");
      await finished(page);
      equal(button(), null);

      put("canShare", function ({ files }) { return files.every(function (file) { return file.type === "application/pdf"; }); });
      put("share", async function ({ files }) { shared.push(files[0].name + " " + files[0].type); if (failure) throw new page.app.DOMException("no", failure); });
      typePages(page, "2");
      const { bytes } = await finished(page);
      equal([button().textContent, (await Work.openPdf(bytes)).pages.length], ["Share", 1]);
      failure = "AbortError";
      button().click();
      await new Promise(function (done) { setTimeout(done, 30); });
      equal(button().textContent, "Share");
      failure = "NotAllowedError";
      button().click();
      await until("the button to go", function () { return !button(); });
      equal([shared, page.doc.activeElement === page.find("#split-status a")], [Array(2).fill("a-page-2.pdf application/pdf"), true]);

      page.find('#split-into [value="pages"]').click();
      typePages(page, "");
      equal([(await finished(page)).name, button()], ["a-split.zip", null]);
    } finally { page.close(); }
  });
  test("sending the password twice opens the file once", async function () {
    const page = await openTool("split");
    const open = page.app.PdfWork.openPdf;
    let opened = 0;
    try {
      await page.add(["secret.pdf", await sample("locked.pdf")]);
      page.app.PdfWork.openPdf = function (...values) { opened++; return open(...values); };
      const lock = page.all(".lock")[0], send = function (password) { lock.querySelector("input").value = password; lock.requestSubmit(); };
      send("no");
      send("abc");
      await until("the refusal", function () { return lock.querySelector(".wrong").textContent; });
      send("abc");
      send("abc");
      await until("the file to open", function () { return lock.hidden; });
      equal([opened, page.texts(".caption")], [2, ["pages 1\u20136"]]);
    } finally { page.close(); }
  });
  test("splitting gives one PDF with the pages in the typed order, and a change takes it away", async function () {
    const page = await openTool("split");
    try {
      await page.add(["my contract.pdf", await makePdf(numbered(10))]);
      typePages(page, "8-9, 2");
      page.find("#split-pages").focus();
      const { name, bytes } = await finished(page);
      equal([name, (await Work.openPdf(bytes)).pages.map(function (p) { return p.width; })], ["my contract-pages-8-9_2.pdf", [108, 109, 102]]);
      equal(page.doc.activeElement.id, "split-go"); // not lost with the field that was switched off
      typePages(page, "8-9");
      equal(page.find("#split-status a"), null);
    } finally { page.close(); }
  });
  test("one PDF for each range comes as a ZIP, or as a PDF when there is one range", async function () {
    const page = await openTool("split");
    try {
      await page.add(["عقد.pdf", await makePdf(numbered(10))]);
      page.find('#split-into [value="ranges"]').click();
      typePages(page, "1-3, 5, 5");
      const zip = await finished(page);
      await Work.makeZip([]); // loads the ZIP library in this window too
      const files = window.fflate.unzipSync(zip.bytes);
      const counts = [];
      for (const file in files) counts.push(file + " " + (await Work.openPdf(files[file])).pages.length);
      equal([zip.name, counts], ["عقد-split.zip", ["1-عقد-pages-1-3.pdf 3", "2-عقد-page-5.pdf 1", "3-عقد-page-5.pdf 1"]]);
      equal(page.texts("#split-status")[0].startsWith("Your ZIP file is ready: 3 PDFs, "), true);
      typePages(page, "4");
      equal((await finished(page)).name, "عقد-page-4.pdf");
    } finally { page.close(); }
  });
  test("every page can become a PDF of its own, without typing anything", async function () {
    const page = await openTool("split");
    const see = function () { return [page.texts(".caption"), page.texts("#split-sum")[0]]; };
    try {
      await page.add(["my scans.pdf", await makePdf(numbered(12))]);
      equal(page.texts("#split-hint"), [App.TEXT.en.splitHint]);
      page.find('#split-into [value="pages"]').click();
      equal(see(), [["page 1", "page 2", "page 3", "page 4", "page 5", "page 6", "pages 7\u201311", "page 12"], "You'll get 12 PDFs in one ZIP file."]);
      equal(page.texts("#split-hint"), [App.TEXT.en.splitHintAll]);
      const zip = await finished(page);
      await Work.makeZip([]); // loads the ZIP library in this window too
      const files = window.fflate.unzipSync(zip.bytes), names = Object.keys(files);
      equal([zip.name, names.length, names[0], names[11]], ["my scans-split.zip", 12, "my scans-page-01.pdf", "my scans-page-12.pdf"]);
      equal((await Work.openPdf(files[names[4]])).pages, [{ width: 105, height: 200 }]);
      typePages(page, "9-11, 2, 10");
      equal(see(), [["page 9", "page 10", "page 11", "page 2"], "You'll get 4 PDFs in one ZIP file. Pages you typed twice are in it once."]);
      typePages(page, "7");
      equal((await finished(page)).name, "my scans-page-7.pdf");
      typePages(page, "20", true);
      equal([page.texts("#split-wrong")[0], page.texts(".group.plain .caption")], ["There is no page 20. This PDF has 12 pages.", ["pages 1\u201312"]]);
      // For one PDF, the pages must be typed.
      typePages(page, "");
      page.find('#split-into [value="one"]').click();
      page.find("#split-go").click();
      equal(page.texts("#split-wrong")[0], App.TEXT.en.errorEmpty);
    } finally { page.close(); }
  });
  test("mistakes show when the user leaves the field or splits, and go away when fixed", async function () {
    const page = await openTool("split");
    const wrong = function () { return page.texts("#split-wrong")[0]; };
    const field = page.find("#split-pages");
    try {
      await page.add(["a.pdf", await makePdf(numbered(24))]);
      page.find("#split-go").click();
      equal([wrong(), page.doc.activeElement === field, field.getAttribute("aria-invalid")],
        ["Type the pages to keep first, for example 1-3, 5, 8-10.", true, "true"]);
      typePages(page, "3");
      equal([wrong(), field.getAttribute("aria-invalid")], ["", "false"]);
      typePages(page, "3, 30");
      equal(wrong(), "");
      typePages(page, "3, 30", true);
      equal(wrong(), "There is no page 30. This PDF has 24 pages.");
      typePages(page, "3, 10-8");
      equal(wrong(), "10-8 is the wrong way around. Write 8-10 instead.");
      page.find("#split-go").click();
      equal([page.find("#split-status").textContent, page.doc.activeElement === field], ["", true]);
    } finally { page.close(); }
  });
  test("a locked file asks for its password first", async function () {
    const page = await openTool("split");
    try {
      await page.add(["secret.pdf", await sample("locked.pdf")]);
      equal([page.texts(".caption"), page.find("#split-form").hidden, page.find("#split-go").hidden], [["locked"], true, true]);
      const lock = page.all(".lock")[0];
      const field = lock.querySelector("input");
      const send = function (password) { field.value = password; lock.requestSubmit(); };
      send("no");
      await until("the refusal", function () { return field.getAttribute("aria-invalid") === "true"; });
      equal(lock.querySelector(".wrong").textContent, App.TEXT.en.wrongPassword);
      send("abc");
      await until("the file to open", function () { return lock.hidden; });
      equal([page.texts(".caption"), page.doc.activeElement.id, page.texts(".notes li")],
        [["pages 1–6"], "split-pages", [App.TEXT.en.noteProtected]]);
    } finally { page.close(); }
  });
  test("a file that can't be opened leaves the one before it in place", async function () {
    const page = await openTool("split");
    try {
      await page.add(["a.pdf", await makePdf(numbered(5))]);
      typePages(page, "2-3");
      await page.add(["photo.jpg", "not a pdf"], ["b.pdf", "neither"]);
      equal([page.texts(".file-name"), page.texts("#split-problems li"), page.texts(".caption")], [
        ["a.pdf"], [App.TEXT.en.errorOneFile, "photo.jpg wasn't added, because it isn't a PDF."], ["pages 2–3"],
      ]);
      await page.add(["b.pdf", await makePdf(numbered(7))]);
      equal([page.texts(".file-name"), page.texts("#split-problems li"), page.texts(".caption"), page.find("#split-pages").value],
        [["b.pdf"], [], ["pages 1–7"], ""]);
    } finally { page.close(); }
  });
  test("file and pages stay when the language changes, and nothing is wider than 320 px", async function () {
    const page = await openTool("split");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await makePdf(numbered(300))]);
      page.find('#split-into [value="ranges"]').click();
      typePages(page, "1-200, 5, 7-9, not_a_page_but_a_very_long_word_without_spaces_in_it", true);
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        equal([root.scrollWidth <= root.clientWidth, page.all(".group").length], [true, 3]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal(page.texts(".caption"), ["1 صفحات 1–200", "2 صفحة 5", "3 صفحات 7–9"]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The Pages screen");

  // What the screen shows, page by page: the number it had, "<", ">" or "v" when it's turned, and "*" when it's selected.
  function pagesOn(page) {
    return page.all("#pages-grid > li").map(function (el, i) {
      equal(el.querySelector(".caption").textContent, String(i + 1));
      const old = el.getAttribute("aria-label").replace(/[\u2066-\u2069]/g, "").match(/^Page (\d+)(?:, was page (\d+))?$/);
      equal(old[1], String(i + 1));
      const turned = el.querySelector("i").style.transform.match(/rotate\((-?\d+)deg/);
      const angle = ((turned ? Number(turned[1]) : 0) % 360 + 360) % 360;
      return (old[2] || old[1]) + { 0: "", 90: ">", 180: "v", 270: "<" }[angle] + (el.getAttribute("aria-selected") === "true" ? "*" : "");
    }).join(" ");
  }
  function clickPages(page, places, options) {
    for (const n of places) {
      page.all("#pages-grid > li")[n - 1].dispatchEvent(new page.app.MouseEvent("click", { bubbles: true, ...options }));
    }
  }
  function pressKey(page, key, options) {
    page.doc.activeElement.dispatchEvent(new page.app.KeyboardEvent("keydown", { key, code: key.length === 1 ? "Key" + key.toUpperCase() : key, bubbles: true, cancelable: true, ...options }));
  }
  function typePlace(page, text) {
    const field = page.find("#pages-place");
    field.value = text;
    field.dispatchEvent(new page.app.Event("change"));
  }
  async function newPdf(page) {
    page.find("#pages-go").click();
    await until("the result", function () { return page.find("#pages-status a"); }, 20);
    const link = page.find("#pages-status a");
    const { doc } = await Work.openPdf(await (await fetch(link.href)).arrayBuffer());
    // The width says which page it is.
    return [link.download, doc.getPages().map(function (p) { return p.getWidth() - 100 + ":" + p.getRotation().angle; }).join(" ")];
  }

  test("it starts with one button, and shows every page once a file is open", async function () {
    const page = await openTool("pages");
    const shown = function () {
      return page.all("button").filter(function (el) { return el.getClientRects().length; }).map(function (el) { return el.textContent || el.getAttribute("aria-label"); });
    };
    const off = function () { return page.all(".tools :disabled").length; };
    try {
      equal(shown(), ["Choose a PDF"]);
      await page.add(["a.pdf", await makePdf(numbered(5))]);
      equal(shown(), ["Select all", "Undo", "Rotate left", "Rotate right", "Delete", "Move one place earlier", "Move one place later", "Save and download", "Choose another PDF"]);
      equal([pagesOn(page), page.texts("#pages-sum"), off()], ["1 2 3 4 5", ["The new PDF will have 5 pages."], 7]);
      clickPages(page, [2]);
      equal([pagesOn(page), page.texts("#pages-sum"), off()], ["1 2* 3 4 5", ["1 page selected."], 1]); // no change to undo yet
      clickPages(page, [2]);
      equal([pagesOn(page), off()], ["1 2 3 4 5", 7]);
    } finally { page.close(); }
  });
  test("pages are turned, deleted and moved, and the new PDF is what the screen shows", async function () {
    const page = await openTool("pages");
    const press = function (name) { page.find("#pages-" + name).click(); };
    try {
      await page.add(["my scan.pdf", await makePdf(numbered(6))]);
      clickPages(page, [2, 3]);
      press("right");
      clickPages(page, [3]);
      press("right");
      press("left");
      press("left");
      press("left");
      equal(pagesOn(page), "1 2<* 3> 4 5 6");
      press("later");
      equal(pagesOn(page), "1 3> 2<* 4 5 6");
      clickPages(page, [3, 5]);
      press("delete");
      equal([pagesOn(page), page.texts("#pages-said"), page.doc.activeElement === page.all("#pages-grid > li")[4]],
        ["1 3> 2< 4 6", ["1 page deleted."], true]);
      clickPages(page, [1, 4]);
      press("earlier"); // they come together
      equal([pagesOn(page), page.find("#pages-earlier").disabled, page.find("#pages-place").value], ["1* 4* 3> 2< 6", true, "1"]);
      typePlace(page, "\u0663"); // 3, on an Arabic keyboard
      equal([pagesOn(page), page.texts("#pages-said")], ["3> 2< 1* 4* 6", ["2 pages moved. The first one is now page 3 of 5."]]);
      equal(await newPdf(page), ["my scan-new.pdf", "3:90 2:270 1:0 4:0 6:0"]);
      equal(page.texts("#pages-status")[0].startsWith("Your PDF is ready: 5 pages, "), true);
      typePlace(page, "99");
      equal([pagesOn(page), page.find("#pages-status a")], ["3> 2< 6 1* 4*", null]);
      typePlace(page, "x");
      equal([pagesOn(page), page.find("#pages-place").value], ["3> 2< 6 1* 4*", "4"]);
    } finally { page.close(); }
  });
  test("every change can be undone, one by one", async function () {
    const page = await openTool("pages");
    const undo = page.find("#pages-undo");
    try {
      await page.add(["a.pdf", await makePdf(numbered(4))]);
      page.find("#pages-all").click();
      equal([pagesOn(page), page.texts("#pages-all"), undo.disabled], ["1* 2* 3* 4*", ["Select none"], true]);
      page.find("#pages-left").click();
      page.find("#pages-all").click();
      clickPages(page, [4]);
      page.find("#pages-delete").click();
      equal(pagesOn(page), "1< 2< 3<");
      undo.click();
      equal(pagesOn(page), "1< 2< 3< 4<*");
      typePlace(page, "1");
      equal(pagesOn(page), "4<* 1< 2< 3<");
      undo.click();
      undo.click();
      equal([pagesOn(page), undo.disabled, page.texts("#pages-said")], ["1* 2* 3* 4*", true, ["The last change is undone."]]);
    } finally { page.close(); }
  });
  test("everything works with the keyboard, and the focus is never lost", async function () {
    const page = await openTool("pages");
    const at = function () { return page.all("#pages-grid > li").indexOf(page.doc.activeElement) + 1; };
    const stops = function () { return page.all('#pages-grid > li[tabindex="0"]').length; };
    try {
      await page.add(["a.pdf", await makePdf(numbered(9))]);
      const columns = page.app.getComputedStyle(page.find("#pages-grid")).gridTemplateColumns.split(" ").length;
      equal([columns, stops()], [3, 1]);
      page.all("#pages-grid > li")[0].focus();
      pressKey(page, "ArrowRight");
      pressKey(page, "ArrowDown");
      pressKey(page, " ");
      equal([at(), pagesOn(page), stops()], [5, "1 2 3 4 5* 6 7 8 9", 1]);
      pressKey(page, "ArrowRight", { shiftKey: true });
      pressKey(page, "ArrowRight", { shiftKey: true });
      equal([at(), pagesOn(page)], [7, "1 2 3 4 5* 6* 7* 8 9"]);
      pressKey(page, "Delete");
      equal([at(), pagesOn(page), page.texts("#pages-said")], [5, "1 2 3 4 8 9", ["3 pages deleted."]]);
      pressKey(page, "z", { ctrlKey: true });
      equal([at() > 0, pagesOn(page)], [true, "1 2 3 4 5* 6* 7* 8 9"]);
      pressKey(page, "Escape");
      pressKey(page, "End");
      pressKey(page, "Enter");
      page.find("#pages-earlier").focus();
      page.find("#pages-earlier").click();
      equal([pagesOn(page), page.doc.activeElement.id], ["1 2 3 4 5 6 7 9* 8", "pages-earlier"]);
      page.find("#pages-later").focus();
      page.find("#pages-later").click();
      equal([pagesOn(page), page.doc.activeElement.id], ["1 2 3 4 5 6 7 8 9*", "pages-earlier"]); // the other arrow can't be used at the end
      page.all("#pages-grid > li")[8].focus();
      pressKey(page, "a", { ctrlKey: true });
      equal(page.texts("#pages-sum"), ["9 pages selected."]);
      pressKey(page, "Delete");
      equal([page.all("#pages-grid > li").length, page.texts("#pages-problems li")], [9, [App.TEXT.en.errorAllPages]]);
    } finally { page.close(); }
  });
  test("saving without a change says what to do, and any change takes that away", async function () {
    const page = await openTool("pages");
    try {
      await page.add(["a.pdf", await makePdf(numbered(3))]);
      page.find("#pages-go").click();
      equal([page.texts("#pages-problems li"), page.texts("#pages-status"), page.doc.activeElement === page.all("#pages-grid > li")[0]],
        [[App.TEXT.en.errorNothing], [""], true]);
      clickPages(page, [1]);
      for (let i = 0; i < 4; i++) page.find("#pages-right").click(); // all the way around
      equal(page.texts("#pages-problems li"), []);
      page.find("#pages-go").click();
      equal(page.texts("#pages-problems li"), [App.TEXT.en.errorNothing]);
    } finally { page.close(); }
  });
  test("pages can be dragged with the mouse, also several at once", async function () {
    const page = await openTool("pages");
    const point = function (type, el, x, y) {
      el.dispatchEvent(new page.app.PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: "mouse", button: 0, buttons: 1, clientX: x, clientY: y }));
    };
    // Goes to the first or the second half of the page at "to".
    const dragPage = function (from, to, part, end = "pointerup") {
      const pages = page.all("#pages-grid > li");
      const start = pages[from - 1].getBoundingClientRect(), stop = pages[to - 1].getBoundingClientRect();
      const x = stop.left + stop.width * part, y = stop.top + stop.height / 3;
      point("pointerdown", pages[from - 1], start.left + 20, start.top + 20);
      point("pointermove", page.doc.body, start.left + 40, start.top + 30);
      point("pointermove", page.doc.body, x, y);
      const seen = [page.all(".held").length || page.doc.querySelectorAll(".held").length, page.all(".gap-before, .gap-after").length];
      point(end, page.doc.body, x, y);
      return seen;
    };
    try {
      await page.add(["a.pdf", await makePdf(numbered(6))]);
      page.find("#pages-grid").scrollIntoView();
      equal([dragPage(1, 3, 0.8), pagesOn(page)], [[1, 1], "2 3 1* 4 5 6"]);
      equal(page.doc.querySelectorAll(".held, .gap-before, .gap-after, .dragging").length, 0);
      clickPages(page, [1]); // comes with the end of dragging, and isn't meant
      equal(pagesOn(page), "2 3 1* 4 5 6");
      equal([dragPage(2, 1, 0.2), pagesOn(page)], [[1, 1], "3* 2 1 4 5 6"]); // one that isn't selected goes alone
      await new Promise(function (done) { setTimeout(done, 100); });
      clickPages(page, [3]);
      dragPage(1, 3, 0.8);
      equal(pagesOn(page), "2 3* 1* 4 5 6");
      dragPage(2, 1, 0.2, "pointercancel");
      equal([pagesOn(page), page.doc.querySelectorAll(".held, .gap-before, .gap-after, .dragging").length], ["2 3* 1* 4 5 6", 0]);
    } finally { page.close(); }
  });
  test("the pages get their pictures, and only numbers when they can't be shown", async function () {
    const page = await openTool("pages");
    const pictures = function () { return page.all("#pages-grid canvas").length; };
    try {
      page.app.frameElement.scrollIntoView(); // pages out of sight aren't drawn
      await page.add(["a.pdf", await makePdf(numbered(3))]);
      page.find("#pages-grid").scrollIntoView();
      await until("the pictures", function () { return pictures() === 3; }, 20);
      page.app.PdfPictures.openPictures = async function () { throw new Error("no"); };
      await page.add(["b.pdf", await makePdf(numbered(4))]);
      await until("the note", function () { return page.texts(".notes li").length; });
      equal([page.texts(".notes li"), page.texts("#pages-grid i"), pictures()], [[App.TEXT.en.noteNoPictures], ["1", "2", "3", "4"], 0]);
      // A library that sees other pages can't be trusted.
      let closed = 0;
      page.app.PdfPictures.openPictures = async function () { return { count: 9, draw: function () { throw new Error("used"); }, close: function () { closed++; } }; };
      await page.add(["c.pdf", await makePdf(numbered(2))]);
      await until("the note", function () { return page.texts(".notes li").length; });
      equal([page.texts("#pages-grid i"), closed], [["1", "2"], 1]);
    } finally { page.close(); }
  });
  test("a locked file asks for its password first, and a wrong file changes nothing", async function () {
    const page = await openTool("pages");
    try {
      await page.add(["secret.pdf", await sample("locked.pdf")]);
      equal([page.texts(".strip .caption"), page.find("#pages-form").hidden, page.find("#pages-go").hidden], [["locked"], true, true]);
      const lock = page.all(".lock")[0];
      lock.querySelector("input").value = "abc";
      lock.requestSubmit();
      await until("the file to open", function () { return lock.hidden; });
      equal([pagesOn(page), page.doc.activeElement === page.all("#pages-grid > li")[0], page.texts(".notes li")], ["1 2 3 4 5 6", true, [App.TEXT.en.noteProtected]]);
      clickPages(page, [2]);
      page.find("#pages-delete").click();
      await page.add(["photo.jpg", "not a pdf"], ["b.pdf", "neither"]);
      equal([page.texts(".file-name"), pagesOn(page), page.texts("#pages-problems li")],
        [["secret.pdf"], "1 3 4 5 6", [App.TEXT.en.errorOnePdf, "photo.jpg wasn't added, because it isn't a PDF."]]);
      await page.add(["b.pdf", await makePdf(numbered(2))]);
      equal([page.texts(".file-name"), pagesOn(page), page.find("#pages-undo").disabled], [["b.pdf"], "1 2", true]);
    } finally { page.close(); }
  });
  test("nothing can be changed while the PDF is saved, so the file is what the screen shows", async function () {
    const page = await openTool("pages");
    const take = page.app.PdfWork.takePages;
    let goOn;
    try {
      await page.add(["a.pdf", await makePdf(numbered(4))]);
      clickPages(page, [1]);
      page.find("#pages-delete").click();
      clickPages(page, [2]);
      page.app.PdfWork.takePages = async function (...values) { await new Promise(function (done) { goOn = done; }); return take(...values); };
      page.find("#pages-right").focus();
      page.find("#pages-go").click();
      await until("the work", function () { return goOn; });
      equal([page.find(".tools").inert, page.find("#pages-form").inert, page.doc.activeElement.id], [true, true, "pages-go"]);
      pressKey(page, "z", { ctrlKey: true });
      equal(pagesOn(page), "2 3* 4");
      goOn();
      await until("the result", function () { return page.find("#pages-status a"); }, 10);
      equal([page.find(".tools").inert, page.texts("#pages-status")[0].startsWith("Your PDF is ready: 3 pages, ")], [false, true]);
      pressKey(page, "z", { ctrlKey: true });
      equal([pagesOn(page), page.find("#pages-status a")], ["1* 2 3 4", null]);
    } finally { page.close(); }
  });
  test("the work stays when the language changes, and everything fits at 320 px", async function () {
    const page = await openTool("pages");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    const lines = function (selector) {
      return new Set(Array.from(page.doc.querySelectorAll(selector), function (el) { return Math.round(el.getBoundingClientRect().top + el.offsetHeight / 2); })).size;
    };
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await makePdf([...numbered(120), [300, 100]])]);
      page.find("#pages-all").click();
      page.find("#pages-right").click();
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        const bar = page.find("#pages-bar").getBoundingClientRect();
        const cut = page.all("#pages-bar *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && el.closest(".act") === null && (box.left < bar.left || box.right > bar.right);
        });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.id || el.tagName; }), lines(".tabs a"), lines(".acts > *")], [true, [], 1, 1]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal([page.texts("#pages-sum"), page.all("#pages-grid > li")[2].getAttribute("aria-label"), page.all('#pages-grid [aria-selected="true"]').length],
        [["تم تحديد 121 صفحة."], "صفحة 3", 121]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The Page numbers screen");

  const markAt = function (page) { return page.all("#numbers-strip .spot").map(function (el) { return [parseInt(el.style.getPropertyValue("--x"), 10), parseInt(el.style.getPropertyValue("--y"), 10)].join(); }); };
  const sheetsOf = function (page) { return page.texts("#numbers-strip .group:not(.piece) .caption").join(" "); };
  function setNumbers(page, name, value) {
    const el = page.find("#numbers-" + name);
    el.value = value;
    el.dispatchEvent(new page.app.Event(el.localName === "input" ? "input" : "change", { bubbles: true }));
  }
  async function takeNumbered(page) {
    page.find("#numbers-go").click();
    await until("the result", function () { return page.find("#numbers-status a") || page.find("#numbers-problems li"); }, 20);
    equal(page.texts("#numbers-problems li"), []);
    const link = page.find("#numbers-status a");
    return { name: link.download, bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }
  // A PDF whose pages have a text at the bottom, except the first one.
  function makeFooters(count) {
    return makePdf(Array(count).fill([595, 842]), function (doc) {
      doc.getPages().slice(1).forEach(function (page) { page.drawRectangle({ x: 290, y: 30, width: 15, height: 8 }); });
    });
  }

  test("it starts with one button, and shows a piece of a page and where the numbers go", async function () {
    const page = await openTool("numbers");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#numbers-empty").hidden, page.find("#numbers-file").hidden], [["Choose a PDF"], false, true]);
      await page.add(["a.pdf", await makePdf(Array(24).fill([595, 842]))]);
      equal([shown(), page.texts("#numbers-sum"), page.texts(".notes li")], [["Add numbers and download", "Choose another PDF"], ["24 pages get a number, from 1 to 24."], []]);
      equal([sheetsOf(page), page.texts(".piece .caption"), markAt(page)], ["1 2 3 pages 4\u201323 24", ["A piece of page 1, enlarged."], Array(4).fill("50,95")]);
      await until("the pictures", function () { return page.all("#numbers-strip .sheets canvas").length === 4; }, 20);
    } finally { page.close(); }
  });
  test("the strip and the sentence follow every choice", async function () {
    const page = await openTool("numbers");
    try {
      await page.add(["a.pdf", await makePdf(Array(24).fill([595, 842]))]);
      page.find('[value="top-left"]').click();
      equal([markAt(page)[0], page.find(".places :checked + span").textContent], ["5,4", "1"]);
      setNumbers(page, "pages", "2-");
      setNumbers(page, "first", "\u0665"); // 5, typed with an Arabic keyboard
      setNumbers(page, "style", "easternArabic");
      equal([sheetsOf(page), page.texts("#numbers-sum"), page.find(".places :checked + span").textContent], ["\u2013 ٥ ٦ pages 4\u201323 ٢٧", ["23 pages get a number, from 5 to 27."], "٥"]);
      equal([markAt(page).length, page.texts(".piece .caption")], [3, ["A piece of page 2, enlarged."]]);
      setNumbers(page, "pages", "12");
      equal([sheetsOf(page), page.texts("#numbers-sum")], ["\u2013 pages 2\u201311 ٥ \u2013 pages 14\u201323 \u2013", ["1 page gets a number: 5."]]);
    } finally { page.close(); }
  });
  test("the first page can go without a number", async function () {
    const page = await openTool("numbers");
    const skip = page.find("#numbers-skip"), off = function () { return page.find("#numbers-go").getAttribute("aria-disabled"); };
    try {
      await page.add(["a.pdf", await makePdf(Array(4).fill([595, 842]))]);
      skip.click();
      equal([sheetsOf(page), page.texts("#numbers-sum"), page.texts(".piece .caption")], ["\u2013 1 2 3", ["3 pages get a number, from 1 to 3."], ["A piece of page 2, enlarged."]]);
      const { bytes } = await takeNumbered(page);
      equal([await textOf(bytes, 1), await textOf(bytes, 2), await textOf(bytes, 4)], ["", "1", "3"]);

      setNumbers(page, "pages", "1-2, 4"); // together with typed pages too
      equal([sheetsOf(page), off()], ["\u2013 1 \u2013 3", "false"]);
      setNumbers(page, "pages", "1");
      equal([sheetsOf(page), page.texts("#numbers-sum"), off()], ["\u2013 \u2013 \u2013 \u2013", ["No page gets a number."], "true"]);
      page.find("#numbers-go").click();
      equal(page.texts("#numbers-status"), [""]);
      setNumbers(page, "pages", "9"); // a mistake: the button says what's wrong
      equal([page.texts("#numbers-sum"), off()], [[""], "false"]);

      // Another file starts from the beginning, and the only page isn't a cover.
      await page.add(["b.pdf", await makePdf([[595, 842]])]);
      equal([skip.checked, page.find("#numbers-skip-line").hidden, sheetsOf(page)], [false, true, "1"]);
    } finally { page.close(); }
  });
  test("the pages that the strip shows", function () {
    const pick = function (...values) { return App.shared.pickPages(...values).join(" "); };
    equal([pick(3, 1, 3, 4), pick(24, 1, 24, 4), pick(24, 2, 24, 4), pick(24, 3, 24, 4), pick(40, 10, 40, 4), pick(1, 1, 1, 4)],
      ["1 2 3", "1 2 3 24", "1 2 3 24", "1 2 3 4 24", "1 10 11 40", "1"]);
  });
  test("mistakes in the fields are shown, and nothing is saved until they are fixed", async function () {
    const page = await openTool("numbers");
    const wrong = function () { return [...page.texts("#numbers-first-wrong"), ...page.texts("#numbers-wrong")]; };
    try {
      await page.add(["a.pdf", await makePdf(Array(3).fill([595, 842]))]);
      setNumbers(page, "first", "x");
      equal([wrong(), page.texts("#numbers-sum"), markAt(page)], [["", ""], [""], []]); // not while typing
      page.find("#numbers-go").click();
      equal([wrong(), page.doc.activeElement.id, page.find("#numbers-first").getAttribute("aria-invalid")], [["Type a whole number, such as 1.", ""], "numbers-first", "true"]);
      setNumbers(page, "first", "0");
      setNumbers(page, "pages", "9");
      page.find("#numbers-go").click();
      equal([wrong(), page.doc.activeElement.id, page.find("#numbers-status").textContent], [["", "There is no page 9. This PDF has 3 pages."], "numbers-pages", ""]);
      equal(["7", " 12 ", "\u0663", "", "-1", "1.5", "1234567"].map(App.readFirst), [7, 12, 3, null, null, null, null]);
    } finally { page.close(); }
  });
  test("the new PDF has the chosen numbers, and a change takes it away", async function () {
    const page = await openTool("numbers");
    try {
      await page.add(["my contract.pdf", await makePdf(Array(3).fill([595, 842]))]);
      setNumbers(page, "style", "english");
      setNumbers(page, "pages", "2-3");
      page.find('[value="top-right"]').click();
      const { name, bytes } = await takeNumbered(page);
      equal([name, await textOf(bytes, 1), await textOf(bytes, 2), await textOf(bytes, 3)], ["my contract-numbered.pdf", "", "Page 1 of 2", "Page 2 of 2"]);
      equal([await placesTaken(bytes, 12, 5), page.texts("#numbers-status")[0].startsWith("Your PDF is ready: 3 pages, ")], [["", "top-right", "top-right"], true]);
      setNumbers(page, "size", "16");
      equal(page.find("#numbers-status a"), null);
    } finally { page.close(); }
  });
  test("it says when there is something in this place already, and shows that page", async function () {
    const page = await openTool("numbers");
    const sum = function () { return page.texts("#numbers-sum")[0]; };
    const warning = " On page 2, there is already something in this place. Choose another place, or leave this page out.";
    try {
      await page.add(["a.pdf", await makeFooters(4)]);
      await until("the warning", function () { return sum().includes("already"); }, 20);
      equal([sum(), page.texts(".piece .caption")], ["4 pages get a number, from 1 to 4." + warning, ["A piece of page 2, enlarged."]]);
      page.find('[value="bottom-right"]').click();
      equal([sum(), page.texts(".piece .caption")], ["4 pages get a number, from 1 to 4.", ["A piece of page 1, enlarged."]]);
    } finally { page.close(); }
  });
  test("locked files, attached files and pages that can't be drawn", async function () {
    const page = await openTool("numbers");
    try {
      await page.add(["locked.pdf", await sample("locked.pdf")]);
      page.find(".lock input").value = "abc";
      page.find(".lock .button").click();
      await until("the pages", function () { return !page.find("#numbers-form").hidden; }, 20);
      equal([page.texts(".notes li"), page.doc.activeElement.value], [["The new PDF won't have this file's password or limits."], "bottom-center"]);
      equal((await Work.openPdf((await takeNumbered(page)).bytes)).pages.length, 6);

      page.app.PdfPictures.openPictures = function () { return Promise.reject(new Error("too old")); };
      await page.add(["b.pdf", await makePdf([[595, 842]], function (doc) { return doc.attach(new Uint8Array([1]), "a.csv"); })]);
      await until("the other file", function () { return page.texts(".file-name")[0] === "b.pdf" && !page.find("#numbers-form").hidden; }, 20);
      equal(page.texts(".notes li"), ["The files attached to this PDF stay in it, as they are.", "The pages can't be shown here, so you see their numbers instead."]);
      equal([sheetsOf(page), await textOf((await takeNumbered(page)).bytes, 1)], ["1", "1"]);
    } finally { page.close(); }
  });

  group("The Watermark screen");

  const setMark = function (page, name, value) {
    const el = page.find("#watermark-" + name);
    el.value = value;
    el.dispatchEvent(new page.app.Event(el.localName === "input" ? "input" : "change", { bubbles: true }));
  };
  // The page follows a moment after the typing.
  async function typeMark(page, text) {
    setMark(page, "text", text);
    await new Promise(function (done) { setTimeout(done, 250); });
  }
  const captions = function (page) { return page.texts("#watermark-strip .caption").map(function (text) { return text.trim(); }).join(" "); };
  // For each page in the strip: is something on it?
  const inked = function (page) { return page.all("#watermark-strip canvas").map(function (canvas) { return lightsOf(canvas).some(function (light) { return light < 240; }) ? "#" : "."; }).join(""); };
  async function takeMarked(page) {
    page.find("#watermark-go").click();
    await until("the result", function () { return page.find("#watermark-status a") || page.find("#watermark-problems li"); }, 20);
    equal(page.texts("#watermark-problems li"), []);
    const link = page.find("#watermark-status a");
    return { name: link.download, bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }
  const blank = function (count) { return makePdf(Array(count).fill([595, 842])); };

  test("it starts with one button, and shows a page with a text on it right away", async function () {
    const page = await openTool("watermark");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#watermark-empty").hidden, page.find("#watermark-file").hidden], [["Choose a PDF"], false, true]);
      await page.add(["a.pdf", await blank(24)]);
      equal([shown(), page.texts("#watermark-sum"), page.texts(".notes li"), page.find("#watermark-text").value], [["Add watermark and download", "Choose another PDF"], ["24 pages get the watermark."], [], "COPY"]);
      equal([captions(page), inked(page)], ["Page 1 2 pages 3\u201323 24", "###"]); // on phones. Laptops have room for more
      page.app.frameElement.style.cssText = "width: 1000px; max-width: none";
      page.find("#watermark-strength").dispatchEvent(new page.app.Event("change"));
      equal([captions(page), inked(page)], ["Page 1 2 3 4 pages 5\u201323 24", "#####"]);
    } finally { page.close(); }
  });
  test("the page follows every choice, and only the chosen pages get the text", async function () {
    const page = await openTool("watermark");
    const large = function () { return page.find("#watermark-strip canvas").toDataURL(); };
    try {
      await page.add(["a.pdf", await blank(24)]);
      const looks = [large()];
      const next = function (change) { change(); looks.push(large()); };
      await typeMark(page, "Only for me");
      looks.push(large());
      next(function () { page.find('[value="repeated"]').click(); });
      next(function () { setMark(page, "size", "large"); });
      next(function () { setMark(page, "color", "red"); });
      next(function () { setMark(page, "strength", "strong"); });
      next(function () { page.all(".ready button")[2].click(); });
      equal([new Set(looks).size, page.find("#watermark-text").value], [7, "CONFIDENTIAL"]);

      setMark(page, "pages", "3-");
      equal([captions(page), inked(page), page.texts("#watermark-sum")], ["Page 3 1 2 3 pages 4\u201323 24", "#..##", ["22 pages get the watermark."]]);
      setMark(page, "pages", "24");
      equal([captions(page), inked(page), page.texts("#watermark-sum")], ["Page 24 1 2 pages 3\u201323 24", "#..#", ["1 page gets the watermark."]]);
    } finally { page.close(); }
  });
  test("mistakes in the fields are shown, and nothing is saved until they are fixed", async function () {
    const page = await openTool("watermark");
    const wrong = function () { return [...page.texts("#watermark-text-wrong"), ...page.texts("#watermark-wrong")]; };
    try {
      await page.add(["a.pdf", await blank(3)]);
      await typeMark(page, "  ");
      equal([wrong(), page.texts("#watermark-sum"), inked(page)], [["", ""], [""], "..."]); // not while typing
      page.find("#watermark-go").click();
      equal([wrong(), page.doc.activeElement.id, page.find("#watermark-text").getAttribute("aria-invalid")], [["Type a text first, such as DRAFT.", ""], "watermark-text", "true"]);
      await typeMark(page, "x");
      setMark(page, "pages", "9");
      page.find("#watermark-go").click();
      equal([wrong(), page.doc.activeElement.id, page.find("#watermark-status").textContent, inked(page)], [["", "There is no page 9. This PDF has 3 pages."], "watermark-pages", "", "..."]);
    } finally { page.close(); }
  });
  test("the new PDF looks like the page on the screen, and a change takes it away", async function () {
    const page = await openTool("watermark");
    try {
      const file = await makePdf([[595, 842], [595, 842], [842, 595]], function (doc) { for (const one of doc.getPages()) one.drawRectangle({ x: 60, y: 60, width: 300, height: 90 }); });
      await page.add(["my contract.pdf", file]);
      await typeMark(page, "\u0646\u0633\u062e\u0629 for you");
      page.find('[value="repeated"]').click();
      setMark(page, "pages", "2-3");
      await until("the pictures", function () { return inked(page) === "####" && lightsOf(page.find("#watermark-strip canvas")).some(function (light) { return light < 20; }); }, 20);
      const { name, bytes } = await takeMarked(page), drawn = await drawAll(bytes, 1100), clean = await drawAll(file, 1100);
      equal([name, page.texts("#watermark-status")[0].startsWith("Your PDF is ready: 3 pages, "), captions(page)], ["my contract-watermark.pdf", true, "Page 2 1 2 3"]);
      equal([differ(drawn[0], clean[0], 15), differ(drawn[1], page.find("#watermark-strip canvas")) < 0.7, differ(drawn[2], clean[2], 15) > 1], [0, true, true]);
      setMark(page, "color", "blue");
      equal(page.find("#watermark-status a"), null);
      await takeMarked(page);
      await typeMark(page, "Other");
      equal(page.find("#watermark-status a"), null);
    } finally { page.close(); }
  });
  test("pages can become images, which can be stopped, and it says what that changes", async function () {
    const page = await openTool("watermark");
    const open = page.app.PdfPictures.openPictures, other = page.find("#watermark-add"), harder = page.find("#watermark-images");
    try {
      await page.add(["a.pdf", await makePdf(Array(30).fill([595, 842]), function (doc) { return doc.attach(new Uint8Array([1]), "a.csv"); })]);
      equal(page.texts(".notes li"), [App.TEXT.en.noteKeptFiles]);
      harder.click();
      equal(page.texts(".notes li"), [App.TEXT.en.noteAttachments]);
      page.app.PdfPictures.openPictures = async function (...values) {
        const pictures = await open(...values);
        return { ...pictures, draw: async function (...wish) { await new Promise(function (done) { setTimeout(done, 120); }); return pictures.draw(...wish); } };
      };
      page.find("#watermark-go").click();
      await until("the count", function () { return /^Making image \d+ of 30/.test(page.find("#watermark-status").textContent); }, 10);
      equal(other.textContent, "Stop");
      other.click();
      await until("the end", function () { return other.textContent === "Choose another PDF"; }, 5);
      equal([page.find("#watermark-status").textContent, page.texts("#watermark-problems li"), page.texts("#watermark-said")], ["", [], ["Stopped. Nothing was saved."]]);

      page.app.PdfPictures.openPictures = async function (...values) { return { ...await open(...values), lacksText: function () { return true; } }; };
      await page.add(["b.pdf", await blank(1)]);
      await until("the page", function () { return inked(page) === "#"; }, 20);
      equal([harder.checked, page.texts(".notes li")], [false, []]); // it doesn't stay for the next file
      harder.click();
      const { bytes } = await takeMarked(page), { doc, pages } = await Work.openPdf(bytes.slice());
      const kinds = doc.context.enumerateIndirectObjects().map(function ([, thing]) { return thing.dict && String(thing.dict.get(window.PDFLib.PDFName.of("Subtype"))); });
      equal([pages.map(round), kinds.includes("/Image"), kinds.includes("/Form"), page.texts(".notes li")], [[[595, 842]], true, false, [App.TEXT.en.noteLackingText]]);
    } finally { page.close(); }
  });
  test("locked files, pages that can't be drawn, and a browser that spoils pictures", async function () {
    const page = await openTool("watermark");
    try {
      await page.add(["locked.pdf", await sample("locked.pdf")]);
      page.find(".lock input").value = "abc";
      page.find(".lock .button").click();
      await until("the pages", function () { return !page.find("#watermark-form").hidden; }, 20);
      equal([page.texts(".notes li"), page.doc.activeElement.id], [["The new PDF won't have this file's password or limits."], "watermark-text"]);
      equal((await Work.openPdf((await takeMarked(page)).bytes)).pages.length, 6);

      page.app.PdfPictures.openPictures = function () { return Promise.reject(new Error("too old")); };
      await page.add(["b.pdf", await blank(2)]);
      await until("the other file", function () { return page.texts(".file-name")[0] === "b.pdf" && !page.find("#watermark-form").hidden; }, 20);
      equal([page.texts(".notes li"), page.find("#watermark-images-line").hidden, inked(page)], [[App.TEXT.en.noteNoPictures], true, "##"]);
      equal((await drawAll((await takeMarked(page)).bytes)).map(function (canvas) { return lightsOf(canvas).some(function (light) { return light < 240; }); }), [true, true]);

      page.app.CompressWork.isBlocked = function () { return true; };
      await page.add(["c.pdf", await blank(2)]);
      await until("the error", function () { return page.texts("#watermark-problems li").length; }, 20);
      equal([page.texts("#watermark-problems li"), page.texts(".file-name")], [[App.TEXT.en.errorBlocked], ["b.pdf"]]);
    } finally { page.close(); }
  });
  test("the first text is in the language of the page until something is typed, and nothing is cut off at 320 px", async function () {
    const page = await openTool("watermark");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    const text = page.find("#watermark-text"), change = page.find("#lang-switch");
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await blank(9)]);
      change.click();
      equal(text.value, "\u0646\u0633\u062e\u0629");
      change.click();
      equal(text.value, "COPY");
      await typeMark(page, "Mine");
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        const { left, right } = page.find("#watermark-file").getBoundingClientRect();
        const cut = page.all("#watermark-file *, #watermark-strip *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < left || box.right > right);
        });
        const low = page.all(".ready button, .patterns label, #watermark-form :is(select, input[type=text])").filter(function (el) { return el.getBoundingClientRect().height < 44; });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.id || el.className || el.tagName; }), low.length, text.value], [true, [], 0, "Mine"]);
        change.click();
      }
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The Password screen");

  const typePassword = function (page, name, value) {
    const el = page.find("#password-" + name);
    el.value = value;
    el.dispatchEvent(new page.app.Event("input", { bubbles: true }));
  };
  // What the strip shows: P for a page, o for an outline and L for the locked sheet, and the captions.
  const seeLock = function (page) {
    const groups = page.all("#password-strip .group").map(function (group) {
      const sheets = Array.from(group.querySelectorAll(".sheets i"), function (sheet) { return sheet.querySelector("svg") ? "L" : group.classList.contains("plain") ? "o" : "P"; });
      return sheets.join("") + " " + group.querySelector(".caption").textContent;
    });
    return [...groups, ...page.texts("#password-sum")];
  };
  async function takeLocked(page) {
    page.find("#password-go").click();
    await until("the result", function () { return page.find("#password-status a") || page.find("#password-problems li"); }, 20);
    equal(page.texts("#password-problems li"), []);
    const link = page.find("#password-status a");
    return { name: link.download, text: page.texts("#password-status")[0], bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }
  const NO_PASSWORD = "Type a password, and the new PDF will only open with it.", ONLY_WITH = "The new PDF will only open with this password.";

  test("it starts with one button, and shows what people see with the password and without it", async function () {
    const page = await openTool("password");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#password-empty").hidden, page.find("#password-file").hidden], [["Choose a PDF"], false, true]);
      await page.add(["my contract.pdf", await makePdf(Array(3).fill([100, 140]))]);
      equal([shown(), seeLock(page), page.find("#password-old").hidden, page.texts(".notes li")], [["Add password and download", "Choose another PDF"], ["ooo pages 1\u20133", NO_PASSWORD], true, []]);
      typePassword(page, "first", "my landlord has a red bike");
      equal(seeLock(page), ["ooo pages 1\u20133", "Type the same password once more, to be sure that it's right."]);
      typePassword(page, "second", "my landlord has a red bike");
      equal(seeLock(page), ["PPP With the password", "L Without it", ONLY_WITH]);
      const { name, text, bytes } = await takeLocked(page);
      equal([name, /^Your PDF is ready: 3 pages, .+ It was checked again: it only opens with the password\./.test(text)], ["my contract-locked.pdf", true]);
      equal([await codeOf(Work.openPdf(bytes)), (await Work.openPdf(bytes, "my landlord has a red bike")).pages.length], ["locked", 3]);
      typePassword(page, "second", "my landlord has a red bik");
      equal([page.find("#password-status a"), seeLock(page).length], [null, 2]);
    } finally { page.close(); }
  });
  test("nothing is saved without a password, or when the two aren't the same", async function () {
    const page = await openTool("password");
    const wrong = function () { return [page.texts("#password-wrong")[0], page.doc.activeElement.id, page.all("#password-fields [aria-invalid=true]").map(function (el) { return el.id; }).join()]; };
    const first = page.find("#password-first"), second = page.find("#password-second"), missing = "Type a password first.", other = App.TEXT.en.errorNotSame;
    try {
      await page.add(["a.pdf", await makePdf([[100, 140]])]);
      equal([wrong()[0], wrong()[2]], ["", ""]);
      page.find("#password-go").click();
      equal(wrong(), [missing, "password-first", "password-first"]);
      typePassword(page, "first", "\u200b"); // can't be seen, and doesn't count
      page.find("#password-go").click();
      equal(wrong()[0], missing);
      typePassword(page, "first", "abc");
      typePassword(page, "second", "ab");
      second.focus();
      page.find("#password-go").click();
      equal(wrong(), [other, "password-second", "password-second"]);
      typePassword(page, "second", "abc");
      equal([wrong()[0], seeLock(page).pop()], ["", ONLY_WITH]);
      typePassword(page, "second", "abcd"); // the user leaves the field
      equal(wrong()[0], "");
      second.dispatchEvent(new page.app.Event("change", { bubbles: true }));
      equal([wrong()[0], page.find("#password-status").textContent], [other, ""]);

      // A password that is shown doesn't have to be typed twice.
      page.find("#password-show").click();
      equal([wrong()[0], first.type, page.find("#password-again").hidden, seeLock(page).length], ["", "text", true, 3]);
      equal([first.spellcheck, first.autocomplete], [false, "new-password"]);
      page.find("#password-show").click();
      equal([first.type, first.value, second.type, second.value, page.find("#password-again").hidden, seeLock(page).length], ["password", "abc", "password", "", false, 2]);
    } finally { page.close(); }
  });
  test("a warning about an easy password comes right under the field, once the typing stops", async function () {
    const page = await openTool("password"), weak = page.find("#password-weak"), warning = "This password is easy to guess. A longer one is safer.";
    const pause = function () { return new Promise(function (done) { setTimeout(done, 800); }); };
    try {
      await page.add(["a.pdf", await makePdf([[100, 140]])]);
      await pause();
      equal(weak.textContent, "");
      typePassword(page, "first", "me");
      typePassword(page, "first", "meow");
      equal(weak.textContent, ""); // not while typing
      await until("the warning", function () { return weak.textContent; });
      equal([weak.textContent, page.texts("#password-sum")], [warning, ["Type the same password once more, to be sure that it's right."]]);
      const field = page.find("#password-first").getBoundingClientRect(), box = weak.getBoundingClientRect();
      equal([box.top >= field.bottom, box.top - field.bottom < 10], [true, true]);
      typePassword(page, "first", "meow2026"); // it stays, without a pause
      equal(weak.textContent, warning);
      typePassword(page, "first", "meow and my landlord has a red bike"); // and goes at once
      equal(weak.textContent, "");
      typePassword(page, "first", "Ramadan2026");
      await until("the warning", function () { return weak.textContent; });
      typePassword(page, "first", "");
      await pause();
      equal(weak.textContent, "");
      typePassword(page, "first", "abc");
      await until("the warning", function () { return weak.textContent; });
      page.find("#password-suggest").click();
      equal(weak.textContent, "");
    } finally { page.close(); }
  });
  test("a suggested password is shown and works, and stays for the next file", async function () {
    const page = await openTool("password"), first = page.find("#password-first");
    try {
      await page.add(["a.pdf", await makePdf([[100, 140]])]);
      page.find("#password-suggest").click();
      const made = first.value;
      equal([made.length, first.type, page.find("#password-show").checked, seeLock(page)], [19, "text", true, ["P With the password", "L Without it", ONLY_WITH]]);
      equal((await Work.openPdf((await takeLocked(page)).bytes, made)).pages.length, 1);
      page.find("#password-suggest").click();
      equal([first.value === made, page.find("#password-status a")], [false, null]);
      const next = first.value;
      await page.add(["b.pdf", await makePdf([[100, 140], [100, 140]])]);
      equal([first.value, seeLock(page)[0], page.find("#password-status a")], [next, "PP With the password", null]);
    } finally { page.close(); }
  });
  test("a file that has a password can lose it, or get another one", async function () {
    const page = await openTool("password");
    const unlock = async function () {
      await page.add(["locked.pdf", await sample("locked.pdf")]);
      page.find(".lock input").value = "abc";
      page.find(".lock .button").click();
      await until("the pages", function () { return !page.find("#password-form").hidden; }, 10);
    };
    try {
      await unlock();
      const [remove, change] = page.all("#password-old input"), go = page.find("#password-go");
      const [one, other] = page.all("#password-old .check").map(function (el) { return el.getBoundingClientRect().width; });
      equal(Math.abs(one - other) < 2, true); // the two choices are equally wide
      equal([page.doc.activeElement === remove, remove.checked, page.find("#password-fields").hidden, go.textContent], [true, true, true, "Remove password and download"]);
      equal([seeLock(page), page.texts(".notes li")], [["PPPPPP pages 1\u20136", "The new PDF will open without a password."], [App.TEXT.en.noteProtected]]);
      const open = await takeLocked(page);
      equal([open.name, open.text.includes("checked"), (await Work.openPdf(open.bytes)).pages.length], ["locked-unlocked.pdf", false, 6]);

      change.click();
      equal([page.find("#password-status a"), go.textContent, page.texts(".notes li"), seeLock(page).pop()], [null, "Add password and download", [App.TEXT.en.noteNewLock], NO_PASSWORD]);
      go.click();
      equal([page.texts("#password-wrong"), page.find("#password-status").textContent], [["Type a password first."], ""]);
      remove.click();
      change.click();
      equal(page.texts("#password-wrong"), [""]);
      typePassword(page, "first", "other");
      typePassword(page, "second", "other");
      const changed = await takeLocked(page);
      equal([changed.name, await codeOf(Work.openPdf(changed.bytes, "abc")), (await Work.openPdf(changed.bytes, "other")).pages.length], ["locked-locked.pdf", "wrongPassword", 6]);

      await unlock(); // the next one starts with the first choice again
      equal([remove.checked, page.find("#password-fields").hidden], [true, true]);
      await page.add(["open.pdf", await makePdf([[100, 140]])]);
      equal([page.find("#password-old").hidden, page.find("#password-fields").hidden, go.textContent], [true, false, "Add password and download"]);
    } finally { page.close(); }
  });
  test("it says what else changes, and when it doesn't work", async function () {
    const page = await openTool("password");
    try {
      await page.add(["signed.pdf", await sample("signed.pdf")]);
      equal(page.texts(".notes li"), [App.TEXT.en.noteSigned]);
      await page.add(["files.pdf", await makeSecret()]);
      equal(page.texts(".notes li"), [App.TEXT.en.noteKeptFiles]);
      page.find("#password-suggest").click();
      const real = page.app.PasswordWork.setPassword;
      page.app.PasswordWork.setPassword = async function () { throw Object.assign(new Error(), { code: "notLocked" }); };
      page.find("#password-go").click();
      await until("the error", function () { return page.texts("#password-problems li").length; });
      equal([page.texts("#password-problems li"), page.find("#password-status").textContent], [[App.TEXT.en.errorDetails], ""]);
      page.app.PasswordWork.setPassword = real;
      equal((await takeLocked(page)).name, "files-locked.pdf");
    } finally { page.close(); }
  });
  test("the Password screen fits at 320 px in both languages", async function () {
    const page = await openTool("password"), change = page.find("#lang-switch");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await sample("locked.pdf")]);
      page.find(".lock input").value = "abc";
      page.find(".lock .button").click();
      await until("the pages", function () { return !page.find("#password-form").hidden; }, 10);
      page.all("#password-old input")[1].click();
      page.find("#password-go").click();
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        const { left, right } = page.find("#password-file").getBoundingClientRect();
        const cut = page.all("#password-file *, #password-strip *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < left || box.right > right);
        });
        const low = page.all("#password-form :is(.check, button, input[type=password])").filter(function (el) { return el.getBoundingClientRect().height < 44; });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.id || el.className || el.tagName; }), low.length], [true, [], 0]);
        change.click();
      }
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The Compress PDF screen");

  // A PDF that gets a lot smaller, with this many pages.
  async function makeHeavy(pages = 1, size = 1200) {
    const image = { data: await photoJpg(size, size), w: size, h: size, dict: { Filter: "DCTDecode" } };
    return pdfWith({ A: image }, Array.from({ length: pages }, function () { return [[288, 288], "q 288 0 0 288 0 0 cm /A Do Q"]; }));
  }
  async function compressed(page) {
    await until("the new PDFs", function () { return page.find("#compress-go").getAttribute("aria-disabled") === "false" && !/\u2026$/.test(page.find("#compress-sum").textContent) || page.find("#compress-problems li"); }, 20);
  }
  const levelSizes = function (page) { return page.texts(".level-size"); };
  function pickLevel(page, level) { page.find('#compress-levels input[value="' + level + '"]').click(); }

  test("it starts with one button, and shows all three sizes and a piece of the page", async function () {
    const page = await openTool("compress");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#compress-empty").hidden, page.find("#compress-file").hidden], [["Choose a PDF"], false, true]);
      const file = await makeHeavy(3);
      await page.add(["scan.pdf", file]);
      equal([shown(), page.find("#compress-go").getAttribute("aria-disabled")], [["Compress and download", "Choose another PDF"], "true"]);
      page.find("#compress-go").click(); // too early, so nothing happens
      equal([page.texts("#compress-status"), page.texts("#compress-sum")[0].endsWith("\u2026")], [[""], true]);
      await compressed(page);
      const old = App.shared ? App.shared.sizeText(file.length) : "", sizes = levelSizes(page).map(parseFloat);
      equal([sizes[0] > sizes[1], sizes[1] > sizes[2], page.find("#compress-levels").hidden, page.all("#compress-strip canvas").length], [true, true, false, 2]);
      equal([page.texts(".caption"), page.texts("#compress-look")], [["Before: " + old, "After: " + levelSizes(page)[1]], ["A piece of page 1, enlarged."]]);
      equal([/^The new PDF is \d\d% smaller: /.test(page.texts("#compress-sum")[0]), page.texts("#compress-sum")[0].endsWith(": " + levelSizes(page)[1] + " instead of " + old + ".")], [true, true]);
      equal(page.texts(".notes li"), []);
    } finally { page.close(); }
  });
  test("the chosen quality is the one that is saved, and another choice takes the result away", async function () {
    const page = await openTool("compress");
    try {
      const file = await makeHeavy(2);
      await page.add(["my scan.pdf", file]);
      await compressed(page);
      const saved = [];
      for (const level of [1, 0, 2]) {
        pickLevel(page, level);
        equal([page.find("#compress-status a"), page.texts(".caption")[1], page.texts("#compress-sum")[0].includes(levelSizes(page)[level])], [null, "After: " + levelSizes(page)[level], true]);
        page.find("#compress-go").click();
        await until("the result", function () { return page.find("#compress-status a"); }, 10);
        const link = page.find("#compress-status a"), bytes = await (await fetch(link.href)).arrayBuffer();
        equal([link.download, page.texts("#compress-status")[0].startsWith("Your PDF is ready: 2 pages, " + levelSizes(page)[level])], ["my scan-small.pdf", true]);
        const { doc } = await Work.openPdf(bytes), name = window.PDFLib.PDFName.of;
        saved.push(String(doc.getPage(1).node.Resources().lookup(name("XObject")).lookup(name("A")).dict.get(name("Width"))));
      }
      equal(saved, ["600", "800", "400"]);
    } finally { page.close(); }
  });
  test("a PDF that is mostly text has no qualities to choose, and says why", async function () {
    const page = await openTool("compress");
    try {
      const words = photoPixels(300, 100, 1).join(" "); // numbers that can't be packed much better
      await page.add(["text.pdf", await makePdf(numbered(3), function (doc, Lib) {
        doc.getPages().forEach(function (one, i) { // packed already, only the last page isn't
          const text = i < 2 ? doc.context.flateStream(words + i) : doc.context.stream(words.slice(0, 9000));
          one.node.set(Lib.PDFName.of("Contents"), doc.context.register(text));
        });
      })]);
      await compressed(page);
      equal([page.find("#compress-levels").hidden, page.texts(".notes li"), page.all("#compress-strip canvas").length, page.all(".sheets i").length], [true, [App.TEXT.en.noteMostlyText], 0, 3]);
      equal(/^The new PDF is \d+% smaller/.test(page.texts("#compress-sum")[0]), true);
      page.find("#compress-go").click();
      await until("the result", function () { return page.find("#compress-status a"); }, 10);
    } finally { page.close(); }
  });
  test("when nothing gets smaller, it says so and offers no download", async function () {
    const page = await openTool("compress");
    const go = page.find("#compress-go"), nothing = function () { return go.hidden || page.find("#compress-problems li"); };
    try {
      // What comes out can't get smaller once more.
      const [small] = (await compress(await makePdf([[100, 100]]))).pdfs;
      await page.add(["small.pdf", await small.arrayBuffer()]);
      await until("the answer", nothing, 10);
      equal([page.texts("#compress-sum"), go.hidden, page.find("#compress-levels").hidden], [[App.TEXT.en.sumNotSmaller], true, true]);

      // A photo with just enough pixels for the middle level only gets smaller at the lowest.
      const [w, h] = [600, 600], canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      canvas.getContext("2d").drawImage(await createImageBitmap(new Blob([await photoJpg(w, h)])), 0, 0);
      const jpg = await new Promise(function (done) { canvas.toBlob(done, "image/jpeg", 0.65); });
      const image = { data: new Uint8Array(await jpg.arrayBuffer()), w, h, dict: { Filter: "DCTDecode" } };
      const once = await pdfWith({ A: image }, [[[288, 288], "q 288 0 0 288 0 0 cm /A Do Q"]]);
      await page.add(["b.pdf", await (await compress(once)).pdfs[0].arrayBuffer()]);
      await until("the answer", nothing, 20);
      equal([page.texts("#compress-sum"), go.hidden, levelSizes(page).slice(0, 2), page.texts(".notes li")], [[App.TEXT.en.sumLowerQuality], true, ["not smaller", "not smaller"], [App.TEXT.en.noteSmallImages]]);
      pickLevel(page, 2);
      equal([go.hidden, /^The new PDF is \d\d% smaller/.test(page.texts("#compress-sum")[0])], [false, true]);
    } finally { page.close(); }
  });
  test("notes say what stays as it is, and what the new PDF won't have", async function () {
    const page = await openTool("compress");
    try {
      const many = await packed(photoPixels(2000, 2000, 1), CompressionStream);
      await page.add(["print.pdf", await pdfWith({ A: { data: many, w: 1000, h: 1000, dict: { ColorSpace: "DeviceCMYK", Filter: "FlateDecode" } } }, [FULL])]);
      await until("the notes", function () { return page.texts(".notes li").length; }, 10);
      equal(page.texts(".notes li"), [App.TEXT.en.noteOtherImages]);
      await page.add(["details.pdf", await makeDetailed()]);
      await until("the notes", function () { return page.texts(".notes li").length > 1; }, 10);
      equal(page.texts(".notes li").slice(0, 2), [App.TEXT.en.noteKeptFiles, App.TEXT.en.noteArchive]);
    } finally { page.close(); }
  });
  test("a locked file asks for its password first, and a wrong file changes nothing", async function () {
    const page = await openTool("compress");
    try {
      await page.add(["secret.pdf", await sample("locked.pdf")]);
      equal([page.texts(".strip .caption"), page.find("#compress-form").hidden, page.find("#compress-go").hidden], [["locked"], true, true]);
      const lock = page.all(".lock")[0];
      lock.querySelector("input").value = "abc";
      lock.requestSubmit();
      await until("the file to open", function () { return !page.find("#compress-form").hidden; }, 20);
      await compressed(page);
      equal([page.texts(".notes li")[0], page.doc.activeElement.id], [App.TEXT.en.noteProtected, "compress-add"]); // the main button is gone: this one can't get smaller
      await page.add(["photo.jpg", "not a pdf"], ["b.pdf", "neither"]);
      equal([page.texts(".file-name"), page.texts("#compress-problems li")], [["secret.pdf"], [App.TEXT.en.errorOnePdf, "photo.jpg wasn't added, because it isn't a PDF."]]);
      page.app.CompressWork.isBlocked = function () { return true; };
      await page.add(["b.pdf", await makePdf([[100, 100]])]);
      equal([page.texts(".file-name"), page.texts("#compress-problems li")], [["secret.pdf"], [App.TEXT.en.errorBlocked]]);
    } finally { page.close(); }
  });
  test("another file stops the work on the first one, and a failure leaves no button", async function () {
    const page = await openTool("compress");
    const own = page.app.CompressWork.compressPdf, ends = [];
    try {
      page.app.CompressWork.compressPdf = function (...values) {
        const work = own(...values);
        work.then(function () { ends.push("done"); }, function (error) { ends.push(error.code); });
        return work;
      };
      await page.add(["first.pdf", await makeHeavy(1, 2400)]);
      await page.add(["second.pdf", await makeHeavy()]);
      await compressed(page);
      await until("both ends", function () { return ends.length === 2; }, 10);
      equal([ends.sort(), page.texts(".file-name")], [["done", "stopped"], ["second.pdf"]]);
      page.app.CompressWork.compressPdf = async function () { throw new Error("no memory"); };
      await page.add(["third.pdf", await makeHeavy()]);
      await until("the error", function () { return page.texts("#compress-problems li").length; }, 10);
      equal([page.texts("#compress-problems li"), page.find("#compress-go").hidden, page.find("#compress-sum").hidden, page.find("#compress-levels").hidden],
        [["third.pdf couldn't be made smaller. It may be too large for this device."], true, true, true]);
    } finally { page.close(); }
  });
  test("file and quality stay when the language changes, and nothing is cut off at 320 px", async function () {
    const page = await openTool("compress");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await makeHeavy()]);
      await compressed(page);
      pickLevel(page, 2);
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        const { left, right } = page.find("#compress-file").getBoundingClientRect();
        const cut = page.all("#compress-file *, #compress-strip *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < left || box.right > right);
        });
        const low = page.all(".level").filter(function (el) { return el.getBoundingClientRect().height < 44; });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.id || el.className || el.tagName; }), low.length], [true, [], 0]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal([page.find("#compress-levels input:checked").value, page.texts(".caption")[1].startsWith("\u0628\u0639\u062f: "), page.texts("#compress-look")], ["2", true, [App.TEXT.ar.lookHint.replace("{page}", "1")]]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The Images screen");

  // A real image of this size, as the bytes of a PNG.
  async function picture(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").fillRect(0, 0, width / 2, height / 2);
    return (await new Promise(function (done) { canvas.toBlob(done); })).arrayBuffer();
  }
  // The shape of every page in the strip: "wide", "tall" or "square".
  function shapes(page) {
    return page.all(".sheets i").map(function (sheet) {
      const shape = sheet.style.getPropertyValue("--w") - sheet.style.getPropertyValue("--h");
      return shape > 0 ? "wide" : shape < 0 ? "tall" : "square";
    });
  }
  function chooseSize(page, size) { page.find('#images-options input[value="' + size + '"]').click(); }
  async function madePdf(page) {
    page.find("#images-go").click();
    await until("the result", function () { return page.find("#images-status a"); });
    const link = page.find("#images-status a");
    const { pages } = await Work.openPdf(await (await fetch(link.href)).arrayBuffer());
    return { name: link.download, pages: pages.map(function (p) { return Math.round(p.width) + "x" + Math.round(p.height); }) };
  }

  test("it starts with one button, and one image is enough", async function () {
    const page = await openTool("images");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#images-empty").hidden, page.find("#images-options").hidden], [["Add images"], false, true]);
      await page.add(["a.png", await picture(40, 30)]);
      equal([shown(), page.find("#images-empty").hidden, page.find("#images-options").hidden], [["Make PDF and download", "Add images"], true, false]);
      await page.add(["photo.jpg", await sample("photo.jpg")]);
      equal([shown(), page.texts(".caption"), shapes(page)], [["Make PDF and download", "Add images", "Remove all"], ["1", "2"], ["wide", "tall"]]);
    } finally { page.close(); }
  });
  test("the PDF has the pages in the shown order, and is named after a single image", async function () {
    const page = await openTool("images");
    try {
      await page.add(["my photo.JPG", await sample("photo.jpg")]);
      equal(await madePdf(page), { name: "my photo.pdf", pages: ["595x842"] });
      await page.add(["b.png", await picture(40, 30)], ["c.png", await picture(50, 50)]);
      equal(page.find("#images-status a"), null); // out of date
      page.all(".file")[2].querySelector(".up").click();
      chooseSize(page, "image");
      equal(await madePdf(page), { name: "images.pdf", pages: ["24x32", "50x50", "40x30"] });
      page.all(".file")[0].querySelector(".remove").click();
      chooseSize(page, "letter");
      equal(await madePdf(page), { name: "images.pdf", pages: ["612x792", "792x612"] });
    } finally { page.close(); }
  });
  test("an image can be rotated, and the strip and the PDF follow", async function () {
    const page = await openTool("images");
    try {
      await page.add(["a.png", await picture(40, 30)], ["b.png", await picture(40, 30)]);
      const button = page.all(".file")[1].querySelector(".rotate");
      button.focus();
      button.click();
      equal([shapes(page), page.doc.activeElement === button, page.texts("#images-said")], [["wide", "tall"], true, ["b.png is rotated."]]);
      chooseSize(page, "image");
      equal((await madePdf(page)).pages, ["40x30", "30x40"]);
      button.click();
      equal([page.find("#images-status a"), shapes(page)], [null, ["wide", "wide"]]);
    } finally { page.close(); }
  });
  test("the buttons for the page size are equally wide, and don't move when another one is chosen", async function () {
    const page = await openTool("images");
    try {
      await page.add(["a.png", await picture(40, 30)]);
      await page.doc.fonts.ready;
      const seen = [];
      for (const width of [362, 1102]) {
        page.app.frameElement.style.width = width + "px";
        const boxes = ["letter", "image", "a4"].flatMap(function (size) {
          chooseSize(page, size);
          return page.all("#images-options .check").map(function (el) { const box = el.getBoundingClientRect(); return [box.width, box.height, el.scrollWidth <= el.clientWidth]; });
        });
        const apart = function (i) { const all = boxes.map(function (box) { return box[i]; }); return Math.max(...all) - Math.min(...all); };
        seen.push(boxes.length, apart(0) < 1.1, apart(1) < 1, boxes.every(function (box) { return box[2]; })); // the lines between them are shared, hence the 1
      }
      equal(seen, [9, true, true, true, 9, true, true, true]);
    } finally { page.close(); }
  });
  test("files that can't be used are left out, with the reason", async function () {
    const page = await openTool("images");
    try {
      const heic = new Uint8Array(40);
      heic.set(new TextEncoder().encode("\0\0\0\x18ftypheic"));
      await page.add(["IMG_1.HEIC", heic], ["a.pdf", await makePdf([[9, 9]])], ["cut.png", (await picture(40, 30)).slice(0, 60)], ["ok.png", await picture(40, 30)]);
      equal([page.texts(".file-name"), page.texts("#images-problems li")], [["ok.png"], [
        "IMG_1.HEIC wasn't added, because it's a HEIC image. Save it as JPG or PNG first.",
        "a.pdf wasn't added, because it isn't a JPG, PNG or WebP image.",
        "cut.png wasn't added, because it's damaged. Try to get a new copy of it.",
      ]]);
    } finally { page.close(); }
  });
  test("WebP images become pages too, and it says when one moves or can't be read", async function () {
    const page = await openTool("images");
    try {
      equal(page.find("#images-input").accept.includes("image/webp"), true);
      await page.add(["shot.webp", EXACT_WEBP], ["photo.webp", await quarters(40, 60, "image/webp")], ["fun.webp", MOVING_WEBP], ["cut.webp", EXACT_WEBP.slice(0, 60)]);
      equal([page.texts(".file-name"), shapes(page), page.texts("#images-problems li")], [["shot.webp", "photo.webp", "fun.webp"], ["wide", "tall", "wide"], ["cut.webp wasn't added, because it's damaged. Try to get a new copy of it."]]);
      equal([page.texts(".notes")[0], page.texts(".notes")[2]], ["", App.TEXT.en.noteMovingPage]);
      chooseSize(page, "image");
      equal(await madePdf(page), { name: "images.pdf", pages: ["3x3", "40x60", "16x8"] });
      const seen = [];
      for (const code of ["tooLarge", "blocked"]) {
        page.app.ResizeWork.openWebp = async function () { throw Object.assign(new Error(), { code }); };
        await page.add(["big.webp", EXACT_WEBP]);
        seen.push(...page.texts("#images-problems li"));
      }
      equal(seen, ["big.webp couldn't be read. It may have been moved, or be too large for this device.", App.TEXT.en.errorBlocked]);
    } finally { page.close(); }
  });
  test("with many images the strip shows the first ones and the last", async function () {
    const page = await openTool("images");
    try {
      const one = await picture(30, 40);
      await page.add(...Array.from({ length: 25 }, function (_, i) { return [i + 1 + ".png", one]; }));
      equal([page.all(".group").length, page.texts(".skipped"), page.texts(".caption").slice(-3)], [12, ["+14"], ["10", "pages 11–24", "25"]]);
      page.all(".file")[24].querySelector(".remove").click();
      equal([page.texts(".skipped"), page.texts(".caption").slice(-1)], [["+13"], ["24"]]);
    } finally { page.close(); }
  });
  test("the images stay when the language changes, and nothing is wider than 320 px", async function () {
    const page = await openTool("images");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.png", await picture(400, 30)], ["صورة.jpg", await sample("photo.jpg")]);
      chooseSize(page, "image");
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        equal([root.scrollWidth <= root.clientWidth, page.all(".file").length, page.all("canvas").length], [true, 2, 4]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal(page.texts("#images-go"), ["إنشاء ملف PDF وتنزيله"]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The File details screen");

  function fill(page, key, text) {
    const field = page.find("#details-field-" + key);
    field.value = text;
    field.dispatchEvent(new page.app.Event("input"));
  }
  const press = function (page, key) { page.find("#details-field-" + key).parentNode.querySelector("button").click(); };
  const tick = function (page, group) { page.find('#details-rest input[value="' + group + '"]').click(); };
  async function saved(page) {
    page.find("#details-go").click();
    await until("the result", function () { return page.find("#details-status a") || page.find("#details-problems li"); }, 10);
    equal(page.texts("#details-problems li"), []);
    const link = page.find("#details-status a");
    return { name: link.download, details: await readAll(await (await fetch(link.href)).arrayBuffer()) };
  }

  test("it starts with one button, and shows what the file says", async function () {
    const page = await openTool("details");
    const shown = function () { return page.texts("#details-part .actions .button:not([hidden])"); };
    const value = function (key) { return page.find("#details-field-" + key).value; };
    try {
      equal([shown(), page.find("#details-empty").hidden, page.find("#details-file").hidden], [["Choose files"], false, true]);
      await page.add(["a.pdf", await makeDetailed()]);
      equal([shown(), page.texts(".caption"), page.texts("#details-sum")],
        [["Save and download", "Choose other files"], ["SecretTitleSecretAuthor"], ["Nothing is changed yet."]]);
      equal([value("title"), value("created").slice(0, 16), value("changed"), page.find("#details-undo").hidden], ["SecretTitle", "2024-03-11T14:05", "", true]);
      equal([page.texts("#details-field-author-hint"), page.texts("#details-field-created-hint"), page.texts("#details-field-changed-hint")], [
        ["Another place in the file says SecretOther."], ["Time zone in the file: UTC+02:00"],
        ["The file says Tuesday, SecretDay, which isn't a proper date."],
      ]);
      equal(page.texts("#details-rest .check").map(function (text) { return text.trim(); }),
        ["restComments", "restPhotos", "restFiles", "restExtra", "restPrograms"].map(function (key) { return App.TEXT.en[key]; }));
      equal(page.texts(".notes li"), [App.TEXT.en.noteArchive]);
    } finally { page.close(); }
  });
  test("details are changed and removed one by one, and the page says what stays", async function () {
    const page = await openTool("details");
    try {
      await page.add(["my contract.pdf", await makeDetailed()]);
      fill(page, "title", "New title");
      press(page, "author");
      equal([page.texts(".caption"), page.doc.activeElement.id], [["New title"], "details-field-author"]);
      for (const key of ["keywords", "creator", "changed"]) press(page, key);
      for (const group of ["photos", "files", "extra", "programs"]) tick(page, group);
      equal(page.texts("#details-sum"), ["The new PDF will still have: Title, Date created, and Names on comments."]);
      const { name, details } = await saved(page);
      equal(name, "my contract-new.pdf");
      equal(Object.values(details.fields).map(function (field) { return field.value; }), ["New title", "", "", "", "", "", "2024-03-11T14:05:33+02:00", ""]);
      equal([details.comments.length, details.photos, details.files, details.extra, details.programs], [2, [], [], [], null]);
      equal(page.texts("#details-status")[0].includes(App.TEXT.en.detailsGone), true);
      fill(page, "created", "2025-01-02T03:04");
      equal(page.find("#details-status a"), null); // out of date
      equal((await saved(page)).details.fields.created.value, "2025-01-02T03:04:00+02:00");
    } finally { page.close(); }
  });
  test("everything can be removed at once, and brought back", async function () {
    const page = await openTool("details");
    try {
      await page.add(["a.pdf", await makeDetailed()]);
      page.find("#details-clear").click();
      equal([page.texts("#details-sum"), page.texts(".caption"), page.all("#details-rest input:not(:checked)").length], [[App.TEXT.en.sumNoDetails], ["No title"], 0]);
      page.find("#details-undo").click();
      equal([page.texts("#details-sum"), page.texts(".caption"), page.all("#details-rest input:checked").length], [["Nothing is changed yet."], ["SecretTitleSecretAuthor"], 0]);
      equal(page.texts("#details-field-changed-hint").length, 1);
      page.find("#details-clear").click();
      const { details } = await saved(page);
      equal([Object.values(details.fields).some(function (field) { return field.value; }), details.comments, details.files], [false, [], []]);
    } finally { page.close(); }
  });
  test("a file without details says so, and saving it promises nothing", async function () {
    const page = await openTool("details");
    try {
      await page.add(["a.pdf", await makePdf([[100, 200]])]);
      equal([page.texts("#details-sum"), page.texts("#details-rest .hint")], [[App.TEXT.en.sumNoDetails], [App.TEXT.en.restNothing]]);
      await saved(page);
      equal(page.texts("#details-status")[0].includes(App.TEXT.en.detailsGone), false);
    } finally { page.close(); }
  });
  test("long lists open with a click, and each line is there", async function () {
    const page = await openTool("details");
    try {
      await page.add(["a.pdf", await makePdf([[9, 9]], function (doc, Lib) {
        const info = doc.context.obj({});
        for (let i = 1; i <= 6; i++) info.set(Lib.PDFName.of("Entry" + i), Lib.PDFString.of("text " + i));
        doc.context.trailerInfo.Info = doc.context.register(info);
      })]);
      const lines = function () { return page.texts("#details-rest li").filter(function (_, i) { return page.all("#details-rest li")[i].checkVisibility(); }); };
      equal(lines(), ["Entry1: text 1", "Entry2: text 2", "Entry3: text 3"]);
      page.find("#details-rest summary").click();
      await until("the short list to go", function () { return lines().length === 6; });
      equal([page.texts("#details-rest summary"), lines()[5]], [["Show all 6"], "Entry6: text 6"]);
    } finally { page.close(); }
  });
  test("a locked file asks for its password first, and a wrong file changes nothing", async function () {
    const page = await openTool("details");
    try {
      await page.add(["secret.pdf", await sample("locked.pdf")]);
      equal([page.texts(".caption"), page.find("#details-form").hidden, page.find("#details-go").hidden], [["locked"], true, true]);
      const lock = page.all(".lock")[0];
      lock.querySelector("input").value = "abc";
      lock.requestSubmit();
      await until("the file to open", function () { return lock.hidden; });
      equal([page.doc.activeElement.id, page.texts(".notes li")], ["details-field-title", [App.TEXT.en.noteProtected]]);
      fill(page, "title", "mine");
      await page.add(["photo.jpg", "not a pdf"]);
      equal([page.texts(".file-name"), page.find("#details-field-title").value, page.texts("#details-problems li")],
        [["secret.pdf"], "mine", ["photo.jpg wasn't added, because it isn't a PDF, JPG or PNG."]]);
      equal((await saved(page)).details.fields.title.value, "mine");
    } finally { page.close(); }
  });
  test("the work stays when the language changes, and nothing is cut off at 320 px", async function () {
    const page = await openTool("details");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await makeDetailed()]);
      fill(page, "title", "a_very_long_title_without_any_spaces_in_it_at_all_and_even_longer");
      tick(page, "photos");
      for (const el of page.all("#details-part details")) el.open = true;
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        const panel = page.find("#details-file").getBoundingClientRect();
        const cut = page.all("#details-file *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < panel.left - 1 || box.right > panel.right + 1);
        });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.tagName; })], [true, []]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal([page.texts("#details-go"), page.find("#details-field-title").value.length, page.find('#details-rest input[value="photos"]').checked],
        [["حفظ وتنزيل"], 65, true]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The File details screen for photos");

  const shownIn = function (page, selector) { return page.all(selector).filter(function (el) { return el.checkVisibility(); }).map(function (el) { return el.textContent.replace(/[\u2066-\u2069]/g, ""); }); };
  async function savedPhotos(page) {
    page.find("#photos-go").click();
    await until("the result", function () { return page.find("#photos-status a") || page.find("#photos-problems li"); }, 10);
    equal(page.texts("#photos-problems li"), []);
    const link = page.find("#photos-status a");
    return { name: link.download, bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }

  test("a photo shows what it says, and is saved without it", async function () {
    const page = await openTool("details");
    try {
      await page.add(["my photo.jpeg", await jpgWith([exifIn(CAMERA)], codes("ftyp"))]);
      equal([shownIn(page, ".actions .button"), page.doc.activeElement.id], [["Remove details and download", "Add photos"], ""]);
      equal(shownIn(page, "#photos-files li li"), [
        "Place: 30.04440, 31.23570", "Time: 2024-03-12 09:30:00", "Camera: Canon SecretCamera (#0123)", "Name: Sara SecretName", "Text: SecretText", "Also: a short video",
      ]);
      equal([page.texts("#photos-sum"), shapes(page)], [[App.TEXT.en.sumPhotos.one], ["tall"]]);
      const { name, bytes } = await savedPhotos(page);
      equal([name, (await clean(bytes)).changed, (await clean(bytes)).facts], ["my photo-new.jpg", false, NOTHING]);
      equal(page.texts("#photos-status")[0].startsWith("Your photo is ready: 1\u00a0KB. " + App.TEXT.en.photosGone.one), true);
    } finally { page.close(); }
  });
  test("several photos come as a ZIP, each with a name of its own", async function () {
    const page = await openTool("details");
    try {
      const plain = new Uint8Array(await picture(4, 2));
      const png = new Uint8Array([...plain.subarray(0, 33), ...chunk("tEXt", codes("Author\0Sara")), ...plain.subarray(33)]);
      await page.add(["a.jpg", await jpgWith([exifIn(CAMERA)])], ["b.png", png], ["A.jpg", await plainJpg()]);
      equal(page.texts("#photos-sum"), ["Photos that say where they were taken: 1 of 3. " + App.TEXT.en.sumPhotos.other]);
      equal(shownIn(page, "#photos-files li li").slice(-2), ["Name: Sara", App.TEXT.en.photoClean]);
      equal(page.texts("#photos-said"), ["3 files added. " + page.texts("#photos-sum")[0]]);
      const zip = await savedPhotos(page);
      await Work.makeZip([]); // loads the ZIP library in this window too
      const files = window.fflate.unzipSync(zip.bytes);
      equal([zip.name, Object.keys(files)], ["photos-new.zip", ["a-new.jpg", "b-new.png", "A-new-2.jpg"]]);
      for (const name in files) equal((await clean(files[name])).changed, false);
      equal(page.texts("#photos-status")[0].startsWith("Your ZIP file is ready: 3 photos, "), true);
      page.all("#photos-files .remove")[2].click();
      equal([page.find("#photos-status a"), page.texts("#photos-files .file-name")], [null, ["a.jpg", "b.png"]]); // out of date
    } finally { page.close(); }
  });
  test("a photo without anything hidden isn't offered as a new one", async function () {
    const page = await openTool("details");
    try {
      await page.add(["a.jpg", await plainJpg()]);
      equal([shownIn(page, ".actions .button"), page.texts("#photos-sum"), shownIn(page, "#photos-files li li")], [["Add photos"], [App.TEXT.en.sumPhotosClean.one], []]);
      await page.add(["b.jpg", await jpgWith([segment(0xe5, codes("something"))])]);
      equal([shownIn(page, ".actions .button").length, shownIn(page, "#photos-files li li")], [2 + 1, [App.TEXT.en.photoClean, App.TEXT.en.photoMore]]);
    } finally { page.close(); }
  });
  test("PDFs and photos each get their own screen, and wrong files change nothing", async function () {
    const page = await openTool("details");
    const pdf = await makePdf([[100, 200]]), photo = await jpgWith([exifIn(CAMERA)]);
    const see = function () { return [shownIn(page, ".file-name"), shownIn(page, ".problems li")]; };
    const heic = codes("\0\0\0\x18ftypheic....");
    try {
      await page.add(["a.pdf", pdf]);
      await page.add(["x.heic", new Uint8Array(heic)], ["x.txt", "hello"]);
      equal(see(), [["a.pdf"], ["x.heic wasn't added, because it's a HEIC image. Save it as JPG or PNG first.", "x.txt wasn't added, because it isn't a PDF, JPG or PNG."]]);
      await page.add(["a.pdf", pdf], ["one.jpg", photo], ["two.jpg", photo]);
      equal(see(), [["one.jpg", "two.jpg"], [App.TEXT.en.errorMixed]]);
      await page.add(["three.jpg", photo], ["x.txt", "hello"]);
      equal(see(), [["one.jpg", "two.jpg", "three.jpg"], ["x.txt wasn't added, because it isn't a PDF, JPG or PNG."]]);
      await page.add(["photo.jpg", pdf]); // the name is wrong
      equal([see(), page.all("#photos-files > li").length], [[["photo.jpg"], []], 0]);
      await page.add(["one.jpg", photo]);
      page.find("#photos-files .remove").click();
      equal([shownIn(page, ".empty p").length > 0, shownIn(page, ".actions .button"), page.doc.activeElement.id], [true, ["Choose files"], "photos-add"]);
    } finally { page.close(); }
  });
  test("with many photos the first ones are listed, and the rest with a click", async function () {
    const page = await openTool("details");
    try {
      const photo = await jpgWith([exifIn(CAMERA)]);
      await page.add(...Array.from({ length: 14 }, function (_, i) { return ["p" + i + ".jpg", photo]; }));
      equal([shownIn(page, "#photos-files .file-name").length, page.all("#photos-strip .group").length, page.texts("#photos-strip .caption")[10], page.texts("#photos-more")], [6, 12, "11\u201313", ["Show all 14"]]);
      page.find("#photos-more").click();
      equal([shownIn(page, "#photos-files .file-name").length, page.doc.activeElement === page.all("#photos-files .remove")[6], page.find("#photos-more").hidden], [14, true, true]);
      page.find("#photos-clear").click();
      equal([shownIn(page, ".file-name"), page.texts("#photos-said"), page.doc.activeElement.id], [[], ["All files removed."], "photos-add"]);
    } finally { page.close(); }
  });
  test("both file buttons take PDFs too, so that phones don't hide the place", async function () {
    const page = new DOMParser().parseFromString(await read("index.html"), "text/html");
    equal(["details", "photos"].map(function (part) { return page.getElementById(part + "-input").accept; }), Array(2).fill(".pdf,application/pdf,image/jpeg,image/png"));
  });
  test("the photos stay when the language changes, and nothing is cut off at 320 px", async function () {
    const page = await openTool("details");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      const long = { ...CAMERA, 0x010e: words("a_very_long_text_without_any_spaces_in_it_at_all_and_even_longer") };
      const wiped = { 0x8825: { 2: [5, 3, new Array(24).fill(0)], 4: [5, 3, new Array(24).fill(0)] } };
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.jpg", await jpgWith([exifIn(long)], codes("ftyp"))], ["b.jpg", await jpgWith([exifIn(wiped)])]);
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        const list = page.find("#photos-files").getBoundingClientRect();
        const cut = page.all("#photos-files *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < list.left - 1 || box.right > list.right + 1);
        });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.tagName; })], [true, []]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal([page.texts("#photos-go"), page.texts("#photos-add"), shownIn(page, "#photos-files li li")[0], shownIn(page, ".notes li")],
        [["إزالة التفاصيل ثم التنزيل"], ["إضافة صور"], "المكان: 30.04440, 31.23570", [App.TEXT.ar.noteWiped]]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The PDF to images screen");

  function choose(page, name, value) {
    const el = page.find("#export-" + name);
    el.value = value;
    if (el.localName === "input") el.dispatchEvent(new page.app.Event("input", { bubbles: true }));
    else el.dispatchEvent(new page.app.Event("change", { bubbles: true }));
  }
  async function pageImages(page) {
    page.find("#export-go").click();
    await until("the result", function () { return page.find("#export-status a") || page.find("#export-problems li"); }, 20);
    equal(page.texts("#export-problems li"), []);
    const link = page.find("#export-status a");
    return { name: link.download, bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }
  // The width of a page says which one it is, see numbered().
  async function shapeOf(bytes) {
    const { width, height } = await createImageBitmap(new Blob([bytes]));
    return width + "x" + height;
  }
  const smallPictures = function (page) { return page.all("#export-strip canvas").length; };

  test("it starts with one button, and shows small pictures of the new images", async function () {
    const page = await openTool("export");
    const shown = function () { return page.texts(".actions .button:not([hidden])"); };
    try {
      equal([shown(), page.find("#export-empty").hidden, page.find("#export-file").hidden], [["Choose a PDF"], false, true]);
      await page.add(["a.pdf", await makePdf(numbered(24))]);
      equal([shown(), page.find("#export-empty").hidden], [["Make images and download", "Choose another PDF"], true]);
      equal([page.texts(".caption").map(function (text) { return text.trim(); }), page.texts(".skipped"), page.texts("#export-sum")], [
        ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "pages 11\u201323", "24"], ["+13"], ["You'll get 24 JPG images in one ZIP file."],
      ]);
      await until("the pictures", function () { return smallPictures(page) === 11; }, 20);
      equal(page.texts(".notes li"), []);
    } finally { page.close(); }
  });
  test("the strip and the sentence follow the typed pages and the format, and mistakes are shown", async function () {
    const page = await openTool("export");
    const see = function () { return [page.texts(".caption").map(function (text) { return text.trim(); }).join(" "), page.texts("#export-sum")[0]]; };
    const field = page.find("#export-pages"), wrong = function () { return page.texts("#export-wrong")[0]; };
    try {
      await page.add(["a.pdf", await makePdf(numbered(24))]);
      choose(page, "pages", "5, 2-3, 5");
      choose(page, "format", "PNG");
      equal(see(), ["5 2 3", "You'll get 3 PNG images in one ZIP file."]);
      await until("the pictures", function () { return smallPictures(page) === 3; }, 20);
      choose(page, "pages", "7");
      equal(see(), ["7", "You'll get 1 PNG image."]);
      choose(page, "pages", "1-8, 11-14, 16-20"); // the ones left out aren't in one row
      equal(see()[0], "1 2 3 4 5 6 7 8 11 12 6 pages 20");
      choose(page, "pages", "30");
      equal([wrong(), page.texts("#export-sum")[0]], ["", ""]);
      page.find("#export-go").click();
      equal([wrong(), page.doc.activeElement === field, page.find("#export-status").textContent], ["There is no page 30. This PDF has 24 pages.", true, ""]);
      choose(page, "pages", "");
      equal([wrong(), page.texts("#export-sum")[0]], ["", "You'll get 24 PNG images in one ZIP file."]);
    } finally { page.close(); }
  });
  test("one page becomes one image with the chosen size and format, and a change takes it away", async function () {
    const page = await openTool("export");
    try {
      const colors = function (doc, Lib) {
        const put = function (x, y, color) { doc.getPage(1).drawRectangle({ x, y, width: 100, height: 50, color: Lib.rgb(...color) }); };
        put(0, 50, [0.86, 0.12, 0.12]); // the same quarters as in quarters()
        put(100, 50, [0.12, 0.67, 0.24]);
        put(0, 0, [0.16, 0.24, 0.82]);
      };
      await page.add(["my contract.pdf", await makePdf([[100, 200], [200, 100]], colors)]);
      choose(page, "pages", "2");
      const jpg = await pageImages(page);
      equal([jpg.name, await shapeOf(jpg.bytes), await look(new Blob([jpg.bytes])), jpg.bytes[0]], ["my contract-page-2.jpg", "1920x960", "RGBW", 0xff]);
      equal(page.texts("#export-status")[0].startsWith("Your image is ready: "), true);
      choose(page, "size", "1280");
      equal(page.find("#export-status a"), null);
      choose(page, "format", "PNG");
      const png = await pageImages(page);
      equal([png.name, await shapeOf(png.bytes), await look(new Blob([png.bytes])), png.bytes[1]], ["my contract-page-2.png", "1280x640", "RGBW", 0x50]);
    } finally { page.close(); }
  });
  test("scans stay sharp in the images", async function () {
    const page = await openTool("export");
    try {
      await page.add(["scan.pdf", await makeStripes()]);
      choose(page, "size", "3500");
      choose(page, "format", "PNG");
      const picture = await createImageBitmap(new Blob([(await pageImages(page)).bytes]));
      const canvas = document.createElement("canvas");
      canvas.width = picture.width;
      canvas.height = picture.height;
      canvas.getContext("2d").drawImage(picture, 0, 0);
      equal([canvas.width, isSharp(canvas)], [4800, true]); // wide pages get more, see planPage()
    } finally { page.close(); }
  });
  test("several pages come as a ZIP, with names that keep their order", async function () {
    const page = await openTool("export");
    try {
      await page.add(["\u0639\u0642\u062f.pdf", await makePdf(numbered(12))]);
      choose(page, "pages", "10, 2");
      choose(page, "size", "1280");
      const zip = await pageImages(page);
      await Work.makeZip([]); // loads the ZIP library in this window too
      const files = window.fflate.unzipSync(zip.bytes), seen = [];
      for (const name in files) seen.push(name + " " + await shapeOf(files[name]));
      equal([zip.name, seen], ["\u0639\u0642\u062f-images.zip", ["\u0639\u0642\u062f-page-10.jpg 704x1280", "\u0639\u0642\u062f-page-02.jpg 653x1280"]]);
      equal(page.texts("#export-status")[0].startsWith("Your ZIP file is ready: 2 images, "), true);
    } finally { page.close(); }
  });
  test("long work can be stopped, and started again", async function () {
    const page = await openTool("export");
    const other = page.find("#export-add"), go = page.find("#export-go");
    const open = page.app.PdfPictures.openPictures;
    let closed = 0;
    try {
      await page.add(["a.pdf", await makePdf(numbered(30))]);
      page.app.PdfPictures.openPictures = async function (...values) {
        const pictures = await open(...values);
        return {
          ...pictures,
          close: function () { closed++; pictures.close(); },
          draw: async function (...wish) { await new Promise(function (done) { setTimeout(done, 120); }); return pictures.draw(...wish); },
        };
      };
      go.click();
      equal([other.disabled, other.textContent, go.getAttribute("aria-disabled")], [true, "Choose another PDF", "true"]);
      await until("the count", function () { return /^Making image \d+ of 30/.test(page.find("#export-status").textContent); }, 10);
      equal([other.disabled, other.textContent], [false, "Stop"]);
      other.click();
      await until("the end", function () { return other.textContent === "Choose another PDF"; }, 5);
      equal([page.find("#export-status").textContent, page.texts("#export-problems li"), page.texts("#export-said"), closed], ["", [], ["Stopped. No images were saved."], 1]);
      page.app.PdfPictures.openPictures = open;
      choose(page, "pages", "3");
      equal((await pageImages(page)).name, "a-page-3.jpg");
    } finally { page.close(); }
  });
  test("a single page that is never finished can be stopped too", async function () {
    const page = await openTool("export");
    const other = page.find("#export-add"), open = page.app.PdfPictures.openPictures;
    let closed = 0;
    try {
      await page.add(["a.pdf", await makePdf(numbered(1))]);
      page.app.PdfPictures.openPictures = async function (...values) {
        const pictures = await open(...values);
        return { ...pictures, close: function () { closed++; pictures.close(); }, draw: function () { return new Promise(function () {}); } };
      };
      page.find("#export-go").click();
      await until("the button", function () { return other.textContent === "Stop"; }, 5);
      other.click();
      await until("the end", function () { return other.textContent === "Choose another PDF"; }, 5);
      equal([page.texts("#export-said"), closed, other.disabled], [["Stopped. No images were saved."], 1, false]);
    } finally { page.close(); }
  });
  test("a page that can't become an image is named, and text that will be missing too", async function () {
    const page = await openTool("export");
    const open = page.app.PdfPictures.openPictures;
    try {
      page.app.PdfPictures.openPictures = async function (...values) {
        const pictures = await open(...values);
        return {
          ...pictures, lacksText: function () { return true; },
          draw: function (number, ...rest) { return number === 2 ? Promise.reject(new Error("no")) : pictures.draw(number, ...rest); },
        };
      };
      await page.add(["a.pdf", await makePdf([[100, 200], [100, 200], [100, 900]])]);
      await until("the notes", function () { return page.texts(".notes li").length === 2; }, 20);
      equal([page.texts(".notes li"), smallPictures(page)], [[App.TEXT.en.noteLackingText, App.TEXT.en.noteLong], 2]);
      page.find("#export-go").click();
      await until("the error", function () { return page.texts("#export-problems li").length; }, 20);
      equal(page.texts("#export-problems li"), [App.TEXT.en.errorExport.replace("{page}", "2")]);
      choose(page, "pages", "1");
      equal([page.texts("#export-problems li"), page.texts(".notes li")], [[], [App.TEXT.en.noteLackingText]]);
      equal((await pageImages(page)).name, "a-page-1.jpg");
    } finally { page.close(); }
  });
  test("a locked file asks for its password first, and a wrong file changes nothing", async function () {
    const page = await openTool("export");
    const open = page.app.PdfPictures.openPictures;
    let openNow = 0;
    page.app.PdfPictures.openPictures = async function (...values) {
      const pictures = await open(...values);
      openNow++;
      return { ...pictures, close: function () { openNow--; pictures.close(); } };
    };
    try {
      await page.add(["secret.pdf", await sample("locked.pdf")]);
      equal([page.texts(".strip .caption"), page.find("#export-form").hidden, page.find("#export-go").hidden], [["locked"], true, true]);
      const lock = page.all(".lock")[0];
      lock.querySelector("input").value = "abc";
      lock.requestSubmit();
      await until("the file to open", function () { return !page.find("#export-form").hidden; }, 20);
      // It has no notes: images have no password anyway.
      equal([page.texts("#export-sum"), page.doc.activeElement.id, page.texts(".notes li")], [["You'll get 6 JPG images in one ZIP file."], "export-pages", []]);
      choose(page, "pages", "6");
      equal((await pageImages(page)).name, "secret-page-6.jpg");
      await page.add(["photo.jpg", "not a pdf"], ["b.pdf", "neither"]);
      equal([page.texts(".file-name"), page.texts(".strip .caption")[0].trim(), page.texts("#export-problems li")],
        [["secret.pdf"], "6", [App.TEXT.en.errorOnePdf, "photo.jpg wasn't added, because it isn't a PDF."]]);
      // A PDF whose pages can't be drawn is no use here.
      const count = page.app.PdfPictures.openPictures;
      page.app.PdfPictures.openPictures = async function () { throw new Error("no"); };
      await page.add(["odd.pdf", await makePdf(numbered(2))]);
      equal([page.texts(".file-name"), page.texts("#export-problems li")], [["secret.pdf"], [App.TEXT.en.errorNoPictures.replace("{name}", "odd.pdf")]]);
      page.app.PdfPictures.openPictures = count;
      await page.add(["b.pdf", await makePdf(numbered(2))]);
      equal([page.texts(".file-name"), page.find("#export-pages").value, page.texts("#export-problems li"), openNow], [["b.pdf"], "", [], 1]);
    } finally { page.close(); }
  });
  test("when the library finds other pages in a damaged PDF, its pages count", async function () {
    const page = await openTool("export");
    const open = page.app.PdfPictures.openPictures;
    try {
      const four = new page.app.Blob([await makePdf(numbered(4))]);
      page.app.PdfPictures.openPictures = function () { return open(four); };
      await page.add(["a.pdf", await makePdf(numbered(2))]);
      equal([page.texts(".notes li"), page.texts("#export-sum")], [[App.TEXT.en.noteIncomplete], ["You'll get 4 JPG images in one ZIP file."]]);
      choose(page, "pages", "4");
      equal(await shapeOf((await pageImages(page)).bytes), "998x1920");
    } finally { page.close(); }
  });
  test("file and choices stay when the language changes, and nothing is cut off at 320 px", async function () {
    const page = await openTool("export");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.pdf", await makePdf([...numbered(300), [100, 900]])]);
      choose(page, "pages", "1-200, 301, not_a_page_but_a_very_long_word_without_spaces_in_it");
      page.find("#export-pages").dispatchEvent(new page.app.Event("change", { bubbles: true }));
      choose(page, "format", "PNG");
      const root = page.doc.documentElement, panel = page.find("#export-file");
      for (const _ of [1, 2]) {
        const { left, right } = panel.getBoundingClientRect();
        const cut = page.all("#export-file *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < left || box.right > right);
        });
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.id || el.tagName; }), page.all(".group").length], [true, [], 12]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal([page.texts("#export-sum"), page.find("#export-format").value], [["\u0633\u062a\u062d\u0635\u0644 \u0639\u0644\u0649 201 \u0635\u0648\u0631\u0629 PNG \u0641\u064a \u0645\u0644\u0641 ZIP \u0648\u0627\u062d\u062f."], "PNG"]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("The Resize images screen");

  function pick(page, name, value) {
    const el = page.find("#resize-" + name);
    el.value = value;
    if (el.localName === "input") el.dispatchEvent(new page.app.Event("input", { bubbles: true }));
    el.dispatchEvent(new page.app.Event("change", { bubbles: true }));
  }
  async function made(page) {
    await until("the new images", function () { return !page.texts("#resize-files .found-in").some(function (text) { return text.includes("working"); }); }, 10);
    return page.texts("#resize-files .after");
  }
  async function savedImages(page) {
    page.find("#resize-go").click();
    await until("the result", function () { return page.find("#resize-status a") || page.find("#resize-problems li"); }, 10);
    equal(page.texts("#resize-problems li"), []);
    const link = page.find("#resize-status a");
    return { name: link.download, bytes: new Uint8Array(await (await fetch(link.href)).arrayBuffer()) };
  }
  // Something that takes room, so that a smaller picture is a smaller file.
  async function photoOf(width, height, type = "image/jpeg") {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext("2d");
    for (let i = 0; i < 3000; i++) {
      pen.fillStyle = "hsl(" + i * 47 % 360 + " 70% " + (30 + i % 50) + "%)";
      pen.fillRect(i * 389 % width, i * 211 % height, 12 + i % 30, 9 + i % 23);
    }
    return (await new Promise(function (done) { canvas.toBlob(done, type, 0.95); })).arrayBuffer();
  }

  test("one image is made smaller right away, and shows its size before and after", async function () {
    const page = await openTool("resize");
    try {
      equal([shownIn(page, ".actions .button"), page.find("#resize-empty").hidden, page.find("#resize-options").hidden], [["Add images"], false, true]);
      await page.add(["my photo.jpeg", await photoOf(2400, 1200)]);
      equal(shownIn(page, ".actions .button"), ["Resize and download", "Add images"]);
      const [before, after] = page.texts("#resize-files .found-in li");
      equal([/^Before: JPG, 2400\u00a0×\u00a01200, [\d.]+\u00a0.B$/.test(before), /^After: JPG, 1920\u00a0×\u00a0960, \d+\u00a0KB \(\d+% smaller\)$/.test(after)], [true, true]);
      equal([/^The new image is \d+% smaller: /.test(page.texts("#resize-sum")[0]), page.texts("#resize-said")[0]], [true, "1 file added. " + page.texts("#resize-sum")[0]]);
      equal([page.texts("#resize-strip .caption")[0], shapes(page)], ["1 " + after.match(/\d+\u00a0KB/)[0], ["wide"]]);
      const { name, bytes } = await savedImages(page);
      const picture = await createImageBitmap(new Blob([bytes]));
      equal([name, picture.width, picture.height, page.texts("#resize-status")[0].startsWith("Your image is ready: ")], ["my photo-new.jpg", 1920, 960, true]);
    } finally { page.close(); }
  });
  test("every choice is followed, and takes the old result away", async function () {
    const page = await openTool("resize");
    try {
      await page.add(["a.jpg", await photoOf(2400, 1200)]);
      const sizes = [];
      for (const quality of ["0.92", "0.8", "0.6"]) {
        pick(page, "quality", quality);
        await made(page);
        sizes.push((await savedImages(page)).bytes.length);
      }
      equal(sizes[0] > sizes[1] && sizes[1] > sizes[2], true);
      pick(page, "size", "1280");
      equal([page.find("#resize-status a"), page.texts("#resize-files .after"), page.texts("#resize-sum")], [null, ["After: working…"], ["Resizing image 1 of 1…"]]);
      equal((await made(page))[0].startsWith("After: JPG, 1280\u00a0×\u00a0640, "), true);
      equal(page.texts("#resize-said"), page.texts("#resize-sum"));
      equal(page.find("#resize-quality-choice").hidden, false);
      pick(page, "format", "PNG");
      equal([(await made(page))[0].startsWith("After: PNG, 1280"), page.find("#resize-quality-choice").hidden], [true, true]);
      pick(page, "format", "WebP");
      const { name, bytes } = await savedImages(page); // it waits for the new one
      equal([name, new TextDecoder().decode(bytes.subarray(8, 12))], ["a-new.webp", "WEBP"]);
    } finally { page.close(); }
  });
  test("a size can be typed, and a mistake is shown when leaving the field or saving", async function () {
    const page = await openTool("resize");
    try {
      await page.add(["a.jpg", await photoOf(2400, 1200)]);
      equal(page.find("#resize-own").hidden, true);
      pick(page, "size", "own");
      equal([page.find("#resize-own").hidden, (await made(page))[0].startsWith("After: JPG, 2400\u00a0×\u00a01200")], [false, true]);
      pick(page, "width", "٦٠٠");
      equal([(await made(page))[0].startsWith("After: JPG, 600\u00a0×\u00a0300"), page.texts("#resize-wrong")], [true, [""]]);
      pick(page, "height", "1oo");
      equal([page.texts("#resize-wrong"), page.find("#resize-height").getAttribute("aria-invalid")], [["Type a number of pixels, such as 800."], "true"]);
      page.find("#resize-go").click();
      await until("the error", function () { return page.find("#resize-problems li"); });
      equal([page.texts("#resize-problems li"), page.doc.activeElement.id, page.find("#resize-status a")], [["Type a number of pixels, such as 800."], "resize-height", null]);
      pick(page, "height", "100");
      equal([(await made(page))[0].startsWith("After: JPG, 200\u00a0×\u00a0100"), page.texts("#resize-wrong"), page.all("#resize-problems li").length], [true, [""], 0]);
    } finally { page.close(); }
  });
  test("several images come as a ZIP, and notes say what changes in them", async function () {
    const page = await openTool("resize");
    try {
      const png = await picture(40, 30);
      await page.add(["a.jpg", await photoOf(2400, 1200)], ["b.png", png], ["A.png", png], ["long.jpg", await photoOf(500, 4000)]);
      equal([page.texts("#resize-strip .caption").length, page.texts(".notes li")], [4, [App.TEXT.en.noteKeptPng, App.TEXT.en.noteKeptPng, App.TEXT.en.noteLong]]);
      pick(page, "format", "JPG");
      await made(page);
      equal(page.texts(".notes li"), [App.TEXT.en.noteWhite, App.TEXT.en.noteWhite, App.TEXT.en.noteLong]);
      const zip = await savedImages(page);
      await Work.makeZip([]); // loads the ZIP library in this window too
      const files = window.fflate.unzipSync(zip.bytes);
      equal([zip.name, Object.keys(files)], ["images-new.zip", ["a-new.jpg", "b-new.jpg", "A-new-2.jpg", "long-new.jpg"]]);
      equal([page.texts("#resize-status")[0].startsWith("Your ZIP file is ready: 4 images, "), /^Together, the new images are \d+% smaller: /.test(page.texts("#resize-sum")[0])], [true, true]);
    } finally { page.close(); }
  });
  test("files that can't be used are left out, and other tools send some images here", async function () {
    const page = await openTool("resize"), webp = await quarters(40, 20, "image/webp");
    try {
      await page.add(["x.heic", new Uint8Array(codes("\0\0\0\x18ftypheic...."))], ["x.txt", "hello"], ["cut.png", (await picture(40, 30)).slice(0, 60)], ["a.webp", webp]);
      equal([page.texts("#resize-files .file-name"), page.texts("#resize-problems li")], [["a.webp"], [
        "x.heic wasn't added, because it's a HEIC image. Save it as JPG or PNG first.",
        "x.txt wasn't added, because it isn't an image that can be opened here.",
        "cut.png wasn't added, because it's damaged. Try to get a new copy of it.",
      ]]);
    } finally { page.close(); }
    for (const [tool, name, kind, bytes] of [["images", "a.gif", "GIF", codes("GIF89a....")], ["details", "a.webp", "WebP", webp]]) {
      const other = await openTool(tool);
      try {
        await other.add([name, new Uint8Array(bytes)]);
        equal(shownIn(other, ".problems li"), [name + " wasn't added, because it's a " + kind + ' image. Save it as JPG first, with "Resize images" above.']);
      } finally { other.close(); }
    }
  });
  test("many images share the strip and the list, and the numbers in the texts are right", async function () {
    const page = await openTool("resize");
    try {
      const png = await picture(40, 30);
      await page.add(...Array.from({ length: 14 }, function (_, i) { return ["p" + i + ".png", png]; }));
      equal([shownIn(page, "#resize-files .file-name").length, page.all("#resize-strip .group").length, page.texts("#resize-more")], [6, 12, ["Show all 14"]]);
      page.find("#resize-more").click();
      equal([shownIn(page, "#resize-files .file-name").length, page.doc.activeElement === page.all("#resize-files .remove")[6]], [14, true]);
      for (const _ of [1, 2]) {
        const wrong = page.all("#resize-size option").filter(function (el) { return Number(el.value) && !el.textContent.includes(el.value); });
        equal(wrong.length, 0);
        page.find("#lang-switch").click();
      }
    } finally { page.close(); }
  });
  test("the images stay when the language changes, and nothing is cut off at 320 px, with the links in one line", async function () {
    const page = await openTool("resize");
    const before = (function () { try { return localStorage.getItem(App.LANG_KEY); } catch (e) { return null; } })();
    try {
      page.app.frameElement.style.width = "322px";
      await page.add(["a_very_long_file_name_without_any_spaces_in_it_at_all.jpg", await photoOf(2400, 900)], ["b.png", await picture(40, 30)]);
      pick(page, "size", "own");
      pick(page, "width", "x");
      const root = page.doc.documentElement;
      for (const _ of [1, 2]) {
        await until("the new images", function () { return !/working|جارٍ العمل/.test(page.find("#resize-files").textContent); }, 10);
        const list = page.find("#resize-files").getBoundingClientRect();
        const cut = page.all("#resize-files *, #resize-options *").filter(function (el) {
          const box = el.getBoundingClientRect();
          return box.width && (box.left < list.left - 1 || box.right > list.right + 1);
        });
        const lines = new Set(Array.from(page.doc.querySelectorAll(".tabs a"), function (el) { return el.offsetTop; }));
        equal([root.scrollWidth <= root.clientWidth, cut.map(function (el) { return el.tagName; }), lines.size], [true, [], 1]);
        page.find("#lang-switch").click();
      }
      page.find("#lang-switch").click();
      equal([page.texts("#resize-go"), page.texts("#resize-wrong"), page.texts("#resize-files .found-in li")[0].startsWith("قبل: JPG، 2400\u00a0×\u00a0900، ")],
        [["تغيير الحجم ثم التنزيل"], ["اكتب عددًا من البكسلات، مثل 800."], true]);
    } finally {
      page.close();
      try { if (before === null) localStorage.removeItem(App.LANG_KEY); else localStorage.setItem(App.LANG_KEY, before); } catch (e) {}
    }
  });

  group("Offline and installing");

  // FILES, VERSION and the functions used here are in sw.js.
  const OWN_FILES = FILES.filter(function (file) { return /\.(html|css|js|webmanifest)$/.test(file) && !file.startsWith("lib/"); });

  test("the offline copy has every file the app needs, and no others", async function () {
    const page = new DOMParser().parseFromString(await read("index.html"), "text/html");
    const needed = ["index.html", "manifest.webmanifest"];
    for (const el of page.querySelectorAll("script[src], link[href]")) needed.push(el.getAttribute("src") || el.getAttribute("href"));
    for (const found of (await read("style.css")).matchAll(/url\("([^"]+)"\)/g)) needed.push(found[1]);
    for (const icon of JSON.parse(await read("manifest.webmanifest")).icons) needed.push(icon.src);
    for (const file of OWN_FILES.filter(function (file) { return file.endsWith(".js"); })) {
      for (const found of (await read(file)).matchAll(/"(lib\/[^"]+)"/g)) needed.push(found[1]);
    }
    equal([...FILES].sort(), Array.from(new Set(needed)).sort());
  });
  test("the version in sw.js belongs to these files", async function () {
    const contents = await Promise.all(FILES.map(async function (file) {
      return (await fetch(file, { cache: "no-store" })).arrayBuffer();
    }));
    const right = await fingerprint(contents);
    if (VERSION !== right) throw new Error('A file changed. In sw.js, write: const VERSION = "' + right + '";');
  });
  test("only the app's own files are answered from the copy", function () {
    const at = function (address) { return fileFor(new URL(address, location.href).href); };
    equal(["./", "./?from=home", "index.html#split", "lib/fflate.js"].map(at), ["index.html", "index.html", "index.html", "lib/fflate.js"]);
    equal(["tests.html", "sw.js", "lib/", "nothing.js", "/elsewhere/app.js", "https://example.invalid/app.js"].map(at), Array(6).fill(null));
  });
  test("the browser asks before unsaved work is lost, and only then", async function () {
    const asks = function (page) { return !page.app.dispatchEvent(new page.app.Event("beforeunload", { cancelable: true })); };
    const pulls = function (page) { return [page.doc.documentElement, page.doc.body].map(function (el) { return page.app.getComputedStyle(el).overscrollBehaviorY; }).join(); };
    const one = await makePdf([[100, 200], [100, 200]]);
    const pages = await openTool("pages"), merge = await openTool("merge"), details = await openTool("details"), split = await openTool("split");
    try {
      equal([asks(pages), pulls(pages)], [false, "auto,auto"]);
      await pages.add(["a.pdf", one]);
      equal([asks(pages), pulls(pages)], [false, "contain,contain"]);
      pages.all("#pages-grid > li")[0].click();
      equal(asks(pages), false);
      pages.find("#pages-delete").click();
      equal(asks(pages), true);
      pages.find("#pages-go").click();
      await until("the result", function () { return pages.find("#pages-status a"); }, 10);
      equal(asks(pages), false);
      pages.find("#pages-undo").click(); // back to how the file is

      await merge.add(["a.pdf", one]);
      equal(asks(merge), false);
      await merge.add(["b.pdf", one]);
      equal(asks(merge), true);
      merge.find("#merge-clear").click();
      equal([asks(merge), pulls(merge)], [false, "auto,auto"]);

      await details.add(["a.pdf", one]);
      equal(asks(details), false);
      details.find("#details-field-title").value = "New";
      details.find("#details-field-title").dispatchEvent(new details.app.Event("input"));
      equal(asks(details), true);

      await split.add(["a.pdf", one]);
      equal([asks(split), asks(pages)], [false, false]);
    } finally { for (const page of [pages, merge, details, split]) page.close(); }
  });
  test("old copies are removed, and those of the other sites stay", async function () {
    const names = ["pdf-image-toolbox-old-test", "pdf-toolbox-old-test", "qr-generator-test"];
    const left = async function () {
      const all = await caches.keys();
      return names.filter(function (name) { return all.includes(name); });
    };
    try {
      for (const name of names) await caches.open(name);
      equal(await left(), names);
      await removeOld();
      equal(await left(), ["qr-generator-test"]);
    } finally {
      for (const name of names) await caches.delete(name);
    }
  });
  test("the browser installs sw.js, and a page then gets the files from the copy", async function () {
    // Only for the folder with the samples, so that it doesn't take over this page.
    const registration = await navigator.serviceWorker.register("sw.js", { scope: "test-files/" });
    const frame = document.createElement("iframe");
    try {
      const worker = registration.installing || registration.waiting || registration.active;
      // It downloads all the files, which takes a while on a slow connection.
      await until("the copy", function () { return ["activated", "redundant"].includes(worker.state); }, 60);
      equal(worker.state, "activated");
      const copy = await caches.open(CACHE);
      equal((await copy.keys()).map(function (request) { return fileFor(request.url); }).sort(), [...FILES].sort());

      // A mark in the copy shows where an answer came from.
      await copy.put("app.js", new Response("from the copy"));
      const loaded = new Promise(function (done) { frame.onload = done; });
      frame.title = "A page that uses the copy";
      frame.src = "test-files/photo.jpg";
      document.body.append(frame);
      await loaded;
      const get = async function (file) { return (await frame.contentWindow.fetch(new URL(file, location.href))).text(); };
      equal([await get("app.js"), (await get("tests.html")).includes("<title>")], ["from the copy", true]);
    } finally {
      frame.remove();
      await registration.unregister();
      await caches.delete(CACHE);
    }
  });
  test("the installed app has the names of the tools, in both languages, and icons of the right size", async function () {
    const manifest = JSON.parse(await read("manifest.webmanifest"));
    const names = function (item) { return [item.name, item.name_localized.ar.value]; };
    const texts = function (key) { return [App.TEXT.en[key], App.TEXT.ar[key]]; };
    equal(names(manifest), texts("appName"));
    equal(manifest.shortcuts.map(names), App.TOOLS.map(function (tool) { return texts(tool + "Title"); }));
    equal(manifest.shortcuts.map(function (item) { return item.url; }), App.TOOLS.map(function (tool) { return "./#" + tool; }));
    for (const icon of manifest.icons) {
      const image = new Image();
      image.src = icon.src;
      await image.decode();
      equal(image.naturalWidth + "x" + image.naturalHeight, icon.sizes);
    }
  });

  group("House rules");

  test("no address of another site in the app's files", async function () {
    const found = [];
    for (const file of [...OWN_FILES, "sw.js"]) {
      for (const url of (await read(file)).match(/(https?:)?\/\/[a-z0-9-]+\.[a-z]+/gi) || []) found.push(file + ": " + url);
    }
    equal(found, []);
  });
  test("the scripts of the page load side by side", async function () {
    const page = new DOMParser().parseFromString(await read("index.html"), "text/html");
    const scripts = Array.from(page.scripts);
    equal(scripts.length > 20, true);
    equal(scripts.filter(function (script) { return !script.defer; }).map(function (script) { return script.getAttribute("src"); }), []);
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
      ["accent", "ground", 4.5], ["accent", "surface", 4.5], ["on-accent", "accent", 4.5], ["on-accent", "accent-strong", 4.5],
      ...["stage", "tint"].flatMap(function (back) { return [["text", back, 4.5], ["muted", back, 4.5], ["accent", back, 4.5], ["danger", back, 4.5], ["edge", back, 3]]; }),
      ["danger", "ground", 4.5], ["danger", "surface", 4.5], ["edge", "ground", 3], ["edge", "surface", 3],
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
  // Run them one by one and show the result. A test that hangs counts as failed.
  // ---------------------------------------------------------------------------

  const results = document.getElementById("results");
  let failed = 0;
  let list = null;
  let shownGroup = null;
  const [part, parts] = (new URLSearchParams(location.search).get("part") || "1/1").split("/").map(Number);
  const chosen = tests.filter(function (_, i) { return i % parts === part - 1; });
  // The live site can be slow.
  const tooLong = function () {
    return new Promise(function (_, failed) { setTimeout(function () { failed(new Error("not finished after 2 minutes")); }, 120000); });
  };
  for (const t of chosen) {
    if (t.group !== shownGroup) {
      shownGroup = t.group;
      const heading = document.createElement("h2");
      heading.textContent = t.group;
      list = document.createElement("ul");
      results.append(heading, list);
    }
    const item = document.createElement("li");
    try {
      await Promise.race([t.run(), tooLong()]);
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
  summary.textContent = failed ? failed + " of " + chosen.length + " tests failed" : "All " + chosen.length + " tests passed";
  summary.style.color = failed ? "light-dark(#b42318, #ff8a80)" : "light-dark(#1a7f37, #5fd18a)";
})();
