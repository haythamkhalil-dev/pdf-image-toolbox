// PDF & Image Toolbox: the Resize images screen. resize-work.js makes the new images, and file-list.js has the
// list and the buttons, the same as in Images to PDF.
//
// The new images are made right away, and again after every change. So the strip shows them the way
// they will be, and the file sizes are the real ones, not guesses.
//
// 1. Choices  what the new images should be like
// 2. Images   opening them, and making the new ones
// 3. Drawing  the strip, the sentence under it, and what each image was and will be
// 4. Saving   one image as it is, several as a ZIP
// 5. Start

(function () {
  "use strict";

  const App = window.Toolbox;
  const Work = window.ResizeWork;

  // The number of pixels that the user typed. Nothing typed gives 0, which means no limit, and
  // anything else than a number gives null.
  App.readPixels = function (typed) {
    const text = App.shared.plainDigits(typed).trim();
    if (!text) return 0;
    return /^\d{1,6}$/.test(text) && Number(text) > 0 ? Number(text) : null;
  };

  // tests.html has no Resize screen, so nothing else starts there.
  if (!document.getElementById("resize-files")) return;

  const say = App.say;
  const { make, makePictureStrip, makePictureSheet, newFile, sizeText, newName, sayAgain } = App.shared;

  const find = function (name) { return document.getElementById("resize-" + name); };
  const sum = find("sum"), options = find("options"), limits = find("limits"), said = find("said"), wrong = find("wrong");
  const size = find("size"), quality = find("quality"), format = find("format"), fields = [find("width"), find("height")];

  // ---------------------------------------------------------------------------
  // 1. Choices
  // ---------------------------------------------------------------------------

  let chosen = readChoices();
  let canWebp = true;

  function readChoices() {
    const [width, height] = size.value === "own" ? fields.map(function (field) { return App.readPixels(field.value) || 0; }) : [0, 0];
    return { limits: { most: Number(size.value) || 0, width, height }, quality: Number(quality.value), kind: format.value };
  }

  // What the new image should be: { width, height, isLong, kind, quality, exact }.
  function planFor({ image }) {
    const kind = Work.planKind(image, chosen.kind, canWebp);
    const isOwn = chosen.limits.width > 0 || chosen.limits.height > 0;
    return { ...Work.planSize(image, chosen.limits), kind, quality: kind === "PNG" ? 1 : chosen.quality, exact: isOwn };
  }

  function choose() {
    clearTimeout(waiting);
    const before = JSON.stringify(chosen);
    chosen = readChoices();
    if (JSON.stringify(chosen) === before) return;
    screen.changed();
    screen.draw();
    work();
  }

  // Not after every key, or it would start with "1" on the way to "1200".
  let waiting = 0;
  function chooseLater() {
    clearTimeout(waiting);
    waiting = setTimeout(choose, 600);
  }

  // Marks what can't be a number of pixels, and gives the first such field. While typing, nothing new
  // is marked.
  function checkFields(isTyping) {
    let first = null;
    for (const field of fields) {
      const isWrong = App.readPixels(field.value) === null;
      if (!isWrong || !isTyping) field.setAttribute("aria-invalid", String(isWrong));
      if (isWrong) first = first || field;
    }
    const text = fields.some(function (field) { return field.getAttribute("aria-invalid") === "true"; }) ? say("errorPixels") : "";
    if (wrong.textContent !== text) sayAgain(wrong, text);
    return first;
  }

  // ---------------------------------------------------------------------------
  // 2. Images
  // ---------------------------------------------------------------------------

  // Besides what newFile() gives, a file has "image" (see resize-work.js), "made" (the new one, or
  // { error }), "plan" (what "made" was made for) and two canvases that show it: in the strip and in the
  // list.
  function newImage(source) {
    const file = newFile(source);
    file.about.picture = make("canvas", "picture");
    file.before = make("li");
    file.after = make("li");
    file.about.found = make("ul", "found-in");
    file.about.found.append(file.before, file.after);
    file.tell = function () { return ""; }; // it's in the list below the name
    return file;
  }

  async function openImage(file, source) {
    try {
      canWebp = await Work.canSaveWebp();
      file.image = await oneByOne(function () { return Work.openImage(source); });
      await oneByOne(function () { return makeNew(file); });
    } catch (error) {
      file.kind = error.kind;
      return { notImage: "errorNotOpened", otherImage: "errorOtherImage", damaged: "errorDamaged" }[error.code] || "errorUnreadable";
    }
    // Nothing can be made here, so the images don't stay in the list.
    if (file.made.error === "blocked") return "errorBlocked";
    file.state = "ready";
    work(); // if the choices changed in the meantime
  }

  // Large photos take a lot of memory while they are open, so there is only one at a time.
  let last = Promise.resolve();
  function oneByOne(job) {
    const next = last.then(job);
    last = next.catch(function () {});
    return next;
  }

  function isUpToDate(file) { return file.plan === JSON.stringify(planFor(file)); }

  async function makeNew(file) {
    const plan = planFor(file);
    let made;
    try {
      made = await Work.makeImage(file.image, plan);
      file.onPage = made.small;
      drawPicture(file);
    } catch (error) {
      made = { error: error.code || "tooLarge" };
      if (!file.onPage) file.onPage = file.about.picture;
    }
    file.made = made;
    file.plan = JSON.stringify(plan);
    file.notes = [
      file.image.cut && "cut",
      file.image.moves && !made.kept && "moving",
      file.image.seeThrough && plan.kind === "JPG" && "white",
      plan.isLong && !made.kept && "long",
      made.kept && (made.kind === "PNG" ? "keptPng" : "kept"),
      made.kind === "PNG" && made.blob.size > file.size && "grownPng",
    ].filter(Boolean);
  }

  function drawPicture({ about: { picture }, onPage }) {
    picture.width = onPage.width;
    picture.height = onPage.height;
    const pen = picture.getContext("2d");
    pen.fillStyle = "white"; // behind see-through pictures, as in the strip
    pen.fillRect(0, 0, picture.width, picture.height);
    pen.drawImage(onPage, 0, 0);
  }

  // Makes all images that don't fit the choices anymore, one after the other. If the choices change
  // while it runs, it goes on with the new ones.
  let working = null;
  function work() {
    working = working || (async function () {
      await null;
      for (let file; (file = nextToMake());) {
        await oneByOne(function () { return makeNew(file); });
        screen.draw();
      }
      working = null;
      if (didWork) said.textContent = sum.textContent;
      didWork = false;
    })();
    return working;
  }
  let didWork = false;
  function nextToMake() {
    const file = screen.files.find(function (file) { return file.state === "ready" && !isUpToDate(file); });
    if (file) didWork = true;
    return file;
  }

  // ---------------------------------------------------------------------------
  // 3. Drawing
  // ---------------------------------------------------------------------------

  // The marks keep this in its order in an Arabic sentence, and what comes after it too.
  function keepOrder(text) { return "\u2066" + text + "\u2069"; }

  function tellImage({ kind, width, height }, bytes) {
    return { kind: keepOrder(kind), pixels: keepOrder(width + "\u00a0\u00d7\u00a0" + height), size: sizeText(bytes) };
  }

  // How much smaller something became, in percent. Less than 0 means that it's larger.
  function percent(now, before) {
    const saved = (1 - now / before) * 100;
    return saved > 0 ? Math.min(99, Math.round(saved)) : Math.round(saved);
  }

  function tellAfter({ name, made, size }) {
    if (made.error) return say("errorTooLarge", { name: name });
    const text = say("imageAfter", tellImage(made, made.blob.size));
    const saved = percent(made.blob.size, size);
    if (!saved) return text;
    return say(saved > 0 ? "smaller" : "larger", { change: text, percent: Math.abs(saved) });
  }

  function isDone(file) { return file.state === "ready" && isUpToDate(file); }

  function draw(files) {
    for (const file of files) {
      const isOpen = file.state === "ready";
      if (isOpen && !isUpToDate(file)) file.notes = []; // they were about the one before
      file.before.textContent = isOpen ? say("imageBefore", tellImage(file.image, file.size)) : "";
      file.after.textContent = !isOpen ? "" : isUpToDate(file) ? tellAfter(file) : say("imageWorking");
      file.after.className = isDone(file) && file.made.error ? "wrong" : "after";
    }
    drawChoices(files);
    drawSum(files);
    const ready = files.filter(function (file) { return file.state === "ready"; });
    limits.hidden = !ready.length;
    const isDimmed = ready.some(function (file) { return file.image.hasLayer && !file.made.kept; });
    limits.textContent = say("resizeLimits") + (isDimmed ? " " + say("resizeDimmed") : "");
    return makePictureStrip(files, function (file) { return makePictureSheet(file.onPage, file.onPage); },
      function (from, to) { return keepOrder(from + "\u2013" + to); }, addSize);
  }

  // The line above the number is as long as the old file, and its thick part as long as the new one.
  function addSize(file, caption) {
    if (!isDone(file) || file.made.error) return;
    caption.classList.add("sized");
    caption.style.setProperty("--part", Math.min(1, file.made.blob.size / file.size).toFixed(3));
    caption.append(" " + sizeText(file.made.blob.size));
  }

  function drawChoices(files) {
    find("own").hidden = size.value !== "own";
    // A PNG keeps every pixel as it is, so there is no quality to choose.
    const ready = files.filter(function (file) { return file.state === "ready"; });
    const isPng = ready.length ? ready.every(function (file) { return planFor(file).kind === "PNG"; }) : chosen.kind === "PNG";
    find("quality-choice").hidden = isPng;
    checkFields(true);
  }

  function drawSum(files) {
    const done = files.filter(isDone), ready = files.filter(function (file) { return file.state === "ready"; });
    const made = done.filter(function (file) { return !file.made.error; });
    sum.hidden = !ready.length || done.length === ready.length && !made.length;
    if (done.length < ready.length) {
      sum.textContent = say("resizing", { n: done.length + 1, total: ready.length });
      return;
    }
    const add = function (sizeOf) { return made.reduce(function (all, file) { return all + sizeOf(file); }, 0); };
    const now = add(function (file) { return file.made.blob.size; }), before = add(function (file) { return file.size; });
    const saved = percent(now, before);
    const key = saved > 0 ? "sumSmaller" : saved < 0 ? "sumLarger" : "sumSame";
    sum.textContent = made.length ? say(key, { n: made.length, percent: Math.abs(saved), size: sizeText(now), old: sizeText(before) }) : "";
  }

  // ---------------------------------------------------------------------------
  // 4. Saving
  // ---------------------------------------------------------------------------

  const ENDS = { JPG: ".jpg", PNG: ".png", WebP: ".webp" };

  async function save(files) {
    const taken = new Set();
    const made = files.map(function (file) { return [newName(file, ENDS[file.made.kind], taken), file.made.blob]; });
    if (made.length === 1) return { bytes: made[0][1], name: made[0][0], images: 1 };
    return { bytes: await window.PdfWork.makeZip(made), name: "images-new.zip", images: made.length };
  }

  // Waits for the images that are still being made.
  async function settle(onStep) {
    choose();
    while (working) {
      const done = screen.files.filter(isDone).length;
      await onStep("resizing", { n: Math.min(done + 1, screen.files.length), total: screen.files.length });
      await Promise.race([working, new Promise(function (go) { setTimeout(go, 200); })]);
    }
  }

  function findStop(files) {
    const field = size.value === "own" && checkFields();
    if (field) return { error: ["errorPixels"], field };
    const failed = files.find(function (file) { return file.made.error; });
    return failed && { error: ["errorTooLarge", { name: failed.name }], field: size };
  }

  // ---------------------------------------------------------------------------
  // 5. Start
  // ---------------------------------------------------------------------------

  const screen = App.startFileList("resize", {
    least: 1,
    unordered: true,
    texts: { working: "savingDetails", failed: "errorResize" },
    newFile: newImage,
    open: openImage,
    drawStrip: draw,
    // Screen readers hear what became of the images in general. The list has the rest.
    added: function () { said.textContent += " " + sum.textContent; },
    settle,
    findStop,
    make: save,
    ready: function ({ images, size }) {
      return images === 1
        ? say("imageReady", { size: sizeText(size) })
        : say("zipReady", { pdfs: say("imagesCount", { n: images }), size: sizeText(size) });
    },
  });

  options.addEventListener("change", function (event) {
    if (fields.includes(event.target)) checkFields();
    choose();
    screen.draw();
  });
  for (const field of fields) {
    field.addEventListener("input", function () {
      checkFields(true);
      chooseLater();
    });
  }

  // Safari can't save WebP.
  Work.canSaveWebp().then(function (can) {
    canWebp = can;
    if (!can) format.querySelector('[value="WebP"]').remove();
  });
})();
