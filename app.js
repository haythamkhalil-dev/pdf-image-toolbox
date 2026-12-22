// PDF Toolbox: the page shell. Everything runs in the browser.
//
// 1. Text      every word of the interface, in English and Arabic
// 2. Language  choosing, saving and showing it
// 3. Tools     showing the tool named in the address, such as #merge
// 4. Start

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Text. Both languages must have the same keys (tests.js checks this).
  //    The Arabic is a draft until the maintainer has reviewed it.
  // ---------------------------------------------------------------------------

  const TEXT = {
    en: {
      appName: "PDF Toolbox",
      navLabel: "Tools",
      mergeTab: "Merge",
      splitTab: "Split",
      imagesTab: "Images to PDF",
      mergeTitle: "Merge PDFs",
      mergeLead: "Join several PDFs into one, in the order you choose.",
      splitTitle: "Split a PDF",
      splitLead: "Take out the pages you need, such as 1-3, 5, 8-10.",
      imagesTitle: "Images to PDF",
      imagesLead: "Turn JPG and PNG images into one PDF, one image per page.",
      notReady: "This tool isn't built yet.",
      footer: "No sign-up, no tracking, no ads.",
    },
    ar: {
      appName: "أدوات PDF",
      navLabel: "الأدوات",
      mergeTab: "دمج",
      splitTab: "تقسيم",
      imagesTab: "صور إلى PDF",
      mergeTitle: "دمج ملفات PDF",
      mergeLead: "اجمع عدة ملفات PDF في ملف واحد، بالترتيب الذي تختاره.",
      splitTitle: "تقسيم ملف PDF",
      // The marks around the range (U+2066, U+2069) keep it left-to-right.
      splitLead: "استخرج الصفحات التي تحتاجها، مثل \u20661-3, 5, 8-10\u2069.",
      imagesTitle: "تحويل الصور إلى PDF",
      imagesLead: "حوّل صور JPG وPNG إلى ملف PDF واحد، صورة في كل صفحة.",
      notReady: "هذه الأداة غير جاهزة بعد.",
      footer: "بلا تسجيل، ولا تتبّع، ولا إعلانات.",
    },
  };

  // ---------------------------------------------------------------------------
  // 2. Language
  // ---------------------------------------------------------------------------

  // All the sites on haythamkhalil.dev share one storage, hence the prefix.
  const LANG_KEY = "pdf-toolbox-lang";
  let lang = "en";

  // The saved choice wins, then the first browser language we have, then English.
  function pickLang(saved, browserLangs) {
    if (Object.hasOwn(TEXT, saved || "")) return saved;
    for (const full of browserLangs || []) {
      const short = full.toLowerCase().split("-")[0];
      if (Object.hasOwn(TEXT, short)) return short;
    }
    return "en";
  }

  // Storage can be blocked. The app must still work, it just won't remember.
  function readSavedLang() {
    try { return localStorage.getItem(LANG_KEY); } catch (e) { return null; }
  }
  function saveLang(value) {
    try { localStorage.setItem(LANG_KEY, value); } catch (e) { /* not remembered */ }
  }

  function showLang(next) {
    lang = next;
    const text = TEXT[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    for (const el of document.querySelectorAll("[data-i18n]")) {
      el.textContent = text[el.dataset.i18n];
    }
    for (const el of document.querySelectorAll("[data-i18n-label]")) {
      el.setAttribute("aria-label", text[el.dataset.i18nLabel]);
    }
    // The button names the other language, in that language.
    const button = document.getElementById("lang-switch");
    button.lang = lang === "ar" ? "en" : "ar";
    button.textContent = lang === "ar" ? "English" : "العربية";
    showTitle();
  }

  // ---------------------------------------------------------------------------
  // 3. Tools
  // ---------------------------------------------------------------------------

  const TOOLS = ["merge", "split", "images"];
  let tool = "merge";

  // "#split" gives "split". Anything unknown gives the first tool.
  function toolFromHash(hash) {
    const name = hash.replace(/^#/, "");
    return TOOLS.includes(name) ? name : TOOLS[0];
  }

  function showTool(next) {
    tool = next;
    for (const section of document.querySelectorAll("[data-tool]")) {
      section.hidden = section.dataset.tool !== tool;
    }
    for (const link of document.querySelectorAll(".tabs a")) {
      if (link.hash === "#" + tool) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    showTitle();
  }

  function showTitle() {
    const text = TEXT[lang];
    document.title = text[tool + "Title"] + " | " + text.appName;
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  function start() {
    showTool(toolFromHash(location.hash));
    showLang(pickLang(readSavedLang(), navigator.languages));

    document.getElementById("lang-switch").addEventListener("click", function () {
      showLang(lang === "ar" ? "en" : "ar");
      saveLang(lang);
    });

    window.addEventListener("hashchange", function () {
      showTool(toolFromHash(location.hash));
      // Take keyboard and screen reader users to the tool they opened.
      document.querySelector('[data-tool="' + tool + '"] h1').focus();
    });
  }

  // For tests.js. tests.html has no language switch, so nothing starts there.
  window.PdfToolbox = { TEXT, TOOLS, LANG_KEY, pickLang, toolFromHash };
  if (document.getElementById("lang-switch")) start();
})();
