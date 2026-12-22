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

  // ---------------------------------------------------------------------------

  group("Text");

  test("English and Arabic have the same keys", function () {
    equal(Object.keys(App.TEXT.ar).sort(), Object.keys(App.TEXT.en).sort());
  });
  test("no text is empty", function () {
    const empty = [];
    for (const lang in App.TEXT) {
      for (const key in App.TEXT[lang]) if (!App.TEXT[lang][key].trim()) empty.push(lang + "." + key);
    }
    equal(empty, []);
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

  group("House rules");

  test("no address of another site in the app's files", async function () {
    const found = [];
    for (const file of ["index.html", "style.css", "app.js"]) {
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
