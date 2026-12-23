// PDF Toolbox: the page shell. Everything runs in the browser.
// Each tool has its own file, such as merge.js. The work on the PDFs is in pdf-work.js.
//
// 1. Text      every word of the interface, in English and Arabic
// 2. Language  choosing, saving and showing it
// 3. Tools     showing the tool named in the address, such as #merge
// 4. Start

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Text. Both languages must have the same keys (tests.js checks this).
  //    The Arabic is a draft until it has been reviewed.
  //    {n} and the like are filled in by say(). A text that changes with a number has one
  //    version per plural form: English has two, Arabic has more.
  // ---------------------------------------------------------------------------

  const TEXT = {
    en: {
      appName: "PDF Toolbox",
      navLabel: "Tools",
      mergeTab: "Merge",
      splitTab: "Split",
      imagesTab: "Images to PDF",
      mergeTitle: "Merge PDFs",
      mergeLead: "Join several PDFs into one. Your files stay on this device.",
      mergeEmpty: "No files yet. Add two or more PDFs, then put them in order.",
      mergeDrop: "You can also drop them here.",
      stripLabel: "Pages of the merged PDF",
      filesLabel: "Files, in order",
      addPdfs: "Add PDFs",
      mergeGo: "Merge and download",
      removeAll: "Remove all",
      pages: { one: "1 page", other: "{n} pages" },
      pageRange: { one: "page {from}", other: "pages {from}\u2013{to}" },
      sizeKB: "{size}\u00a0KB",
      sizeMB: "{size}\u00a0MB",
      fileFacts: "{pages}, {size}",
      opening: "Opening\u2026",
      stripLocked: "locked",
      moveUp: "Move {name} up",
      moveDown: "Move {name} down",
      remove: "Remove {name}",
      moved: "{name} is now number {n} of {total}.",
      added: { one: "1 file added.", other: "{n} files added." },
      removed: "{name} removed.",
      removedAll: "All files removed.",
      lockedFile: "This file is locked with a password.",
      password: "Password",
      unlock: "Unlock",
      wrongPassword: "That password didn't work. Check it and try again.",
      unlocked: "{name} is unlocked.",
      noteIncomplete: "This file is damaged. Some of its pages are missing or blank.",
      noteProtected: "The merged PDF won't have this file's password or limits.",
      noteSigned: "This file is signed. The signature will still show, but it won't be valid in the merged PDF.",
      noteAttachments: "Files attached to this PDF won't be in the merged PDF.",
      errorNotPdf: "{name} wasn't added, because it isn't a PDF.",
      errorDamaged: "{name} wasn't added, because it's damaged. Try to get a new copy of it.",
      errorUnreadable: "{name} couldn't be read. It may have been moved, or be too large for this device.",
      errorNoLibrary: "{name} wasn't added, because part of this page didn't load. Check your connection and try again.",
      errorStillLocked: "Enter the password for {name}, or remove it.",
      errorMerge: "The PDFs couldn't be merged. They may be too large for this device. Try fewer files at a time.",
      needMore: "Add one more PDF to merge.",
      merging: "Merging\u2026",
      mergingFile: "Merging file {n} of {total}\u2026",
      mergingEnd: "Putting the PDF together\u2026",
      mergeDone: "Your PDF is ready: {pages}, {size}.",
      downloadAgain: "Download it again",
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
      mergeLead: "اجمع عدة ملفات PDF في ملف واحد. تبقى ملفاتك على هذا الجهاز.",
      mergeEmpty: "لا توجد ملفات بعد. أضف ملفَّي PDF أو أكثر، ثم رتّبها.",
      mergeDrop: "يمكنك أيضًا إفلاتها هنا.",
      stripLabel: "صفحات الملف المدموج",
      filesLabel: "الملفات بالترتيب",
      addPdfs: "إضافة ملفات PDF",
      mergeGo: "دمج وتنزيل",
      removeAll: "إزالة الكل",
      pages: { one: "صفحة واحدة", two: "صفحتان", few: "{n} صفحات", many: "{n} صفحة", other: "{n} صفحة" },
      // The marks (U+2066, U+2069) keep a range left-to-right.
      pageRange: { one: "صفحة {from}", other: "صفحات \u2066{from}\u2013{to}\u2069" },
      sizeKB: "{size}\u00a0ك.ب",
      sizeMB: "{size}\u00a0م.ب",
      fileFacts: "{pages}، {size}",
      opening: "جارٍ الفتح\u2026",
      stripLocked: "مقفل",
      moveUp: "نقل {name} لأعلى",
      moveDown: "نقل {name} لأسفل",
      remove: "إزالة {name}",
      moved: "أصبح ترتيب {name} رقم {n} من {total}.",
      added: { one: "أُضيف ملف واحد.", two: "أُضيف ملفان.", few: "أُضيفت {n} ملفات.", many: "أُضيف {n} ملفًا.", other: "أُضيف {n} ملف." },
      removed: "أُزيل {name}.",
      removedAll: "أُزيلت كل الملفات.",
      lockedFile: "هذا الملف محمي بكلمة مرور.",
      password: "كلمة المرور",
      unlock: "فتح القفل",
      wrongPassword: "كلمة المرور غير صحيحة. تحقّق منها وحاول مرة أخرى.",
      unlocked: "فُتح {name}.",
      noteIncomplete: "هذا الملف تالف. بعض صفحاته مفقودة أو فارغة.",
      noteProtected: "لن تنتقل كلمة مرور هذا الملف أو قيوده إلى الملف المدموج.",
      noteSigned: "هذا الملف موقّع. سيبقى التوقيع ظاهرًا، لكنه لن يكون صالحًا في الملف المدموج.",
      noteAttachments: "لن تنتقل الملفات المرفقة بهذا الملف إلى الملف المدموج.",
      errorNotPdf: "لم يُضف {name} لأنه ليس ملف PDF.",
      errorDamaged: "لم يُضف {name} لأنه تالف. حاول الحصول على نسخة جديدة منه.",
      errorUnreadable: "تعذّرت قراءة {name}. ربما نُقل من مكانه، أو أن حجمه أكبر مما يحتمله هذا الجهاز.",
      errorNoLibrary: "لم يُضف {name} لأن جزءًا من هذه الصفحة لم يُحمّل. تحقّق من اتصالك وحاول مرة أخرى.",
      errorStillLocked: "أدخل كلمة مرور {name}، أو أزله.",
      errorMerge: "تعذّر دمج الملفات. ربما حجمها أكبر مما يحتمله هذا الجهاز. جرّب عددًا أقل من الملفات.",
      needMore: "أضف ملف PDF آخر لدمجه.",
      merging: "جارٍ الدمج\u2026",
      mergingFile: "جارٍ دمج الملف {n} من {total}\u2026",
      mergingEnd: "جارٍ تجهيز الملف\u2026",
      mergeDone: "ملفك جاهز: {pages}، {size}.",
      downloadAgain: "تنزيله مرة أخرى",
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

  // Gives a text in the current language, with the {values} filled in. For texts with plural
  // forms, values.n picks the form.
  function say(key, values) {
    let text = TEXT[lang][key];
    if (typeof text !== "string") {
      text = text[new Intl.PluralRules(lang).select(values.n)] || text.other;
    }
    return text.replace(/\{(\w+)\}/g, function (all, name) {
      // The marks keep a file name in one piece inside a sentence of the other direction.
      return name === "name" ? "\u2068" + values.name + "\u2069" : values[name];
    });
  }

  // Tools add a function here to redraw their own text after a language change.
  const onLang = [];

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
    for (const redraw of onLang) redraw();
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

    // A file dropped beside a tool would replace the page, and lose the user's work.
    for (const type of ["dragover", "drop"]) {
      window.addEventListener(type, function (event) { event.preventDefault(); });
    }
  }

  // For the tools and tests.js. tests.html has no language switch, so nothing starts there.
  window.PdfToolbox = { TEXT, TOOLS, LANG_KEY, pickLang, toolFromHash, say, onLang };
  if (document.getElementById("lang-switch")) start();
})();
