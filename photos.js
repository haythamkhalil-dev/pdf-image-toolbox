// PDF & Image Toolbox: the File details screen for photos. photo-details.js reads the details and takes
// them out, and file-list.js has the list and the buttons, the same as in Images to PDF.
//
// Photos have nothing to choose: everything in them goes. So the new photo is made right away, and
// the strip shows it, the way it will be.
//
// 1. Photos   reading them, and what each one says
// 2. Drawing  the strip, the sentence under it, and long lists
// 3. Saving   one photo as it is, several as a ZIP
// 4. Start
// 5. Sorting  PDFs and photos have different screens, in the same place

(function () {
  "use strict";

  // tests.html has no File details screen, so nothing starts there.
  if (!document.getElementById("photos-files")) return;

  const App = window.Toolbox;
  const say = App.say;
  const { make, makeSmall, makePictureStrip, makePictureSheet, tellPhoto, newFile, sizeText, baseName } = App.shared;

  const find = function (name) { return document.getElementById("photos-" + name); };
  const sum = find("sum"), list = find("files"), moreButton = find("more"), limits = find("limits"), said = find("said"), addButton = find("add");

  // ---------------------------------------------------------------------------
  // 1. Photos
  // ---------------------------------------------------------------------------

  // Besides what newFile() gives, a photo has "made" (the new photo, as a Blob), "photo" (what
  // cleanPhoto() found) and two canvases that show it: in the strip and in the list.
  function newPhoto(source) {
    const file = newFile(source);
    file.about.picture = make("canvas", "picture");
    file.about.found = make("ul", "found-in");
    return file;
  }

  async function openPhoto(file, source) {
    let bytes;
    try {
      bytes = new Uint8Array(await source.arrayBuffer());
    } catch (error) {
      return "errorUnreadable";
    }
    try {
      const { bytes: made, ...photo } = await window.PhotoDetails.cleanPhoto(bytes);
      file.photo = photo;
      file.made = new Blob([made], { type: photo.kind === "PNG" ? "image/png" : "image/jpeg" });
      // The browser turns it the right way up. It needs an end mark to open a photo that was cut off.
      const whole = photo.cut ? new Blob([await new Blob([made, new Uint8Array([0xff, 0xd9])]).arrayBuffer()]) : file.made;
      file.onPage = await makeSmall(whole);
    } catch (error) {
      return error.code === "notClean" ? "errorNotCleanPhoto" : "errorDamaged";
    }
    const { picture } = file.about;
    picture.width = file.onPage.width;
    picture.height = file.onPage.height;
    const pen = picture.getContext("2d");
    pen.fillStyle = "white"; // behind see-through pictures, as in the strip
    pen.fillRect(0, 0, picture.width, picture.height);
    pen.drawImage(file.onPage, 0, 0);
    const { facts, cut, dimmed } = file.photo;
    file.notes = [facts.wiped && "wiped", dimmed && "dimmed", cut && "cut"].filter(Boolean);
    file.state = "ready";
  }

  // What the old photo says, line by line. "alone" is true when the sentence above the list already
  // says that there is nothing.
  function drawFound(file, alone) {
    if (file.state !== "ready") return;
    const { facts, changed } = file.photo;
    const lines = tellPhoto(facts);
    const parts = [["video", "photoVideo"], ["copy", "photoCopy"]].filter(function ([part]) { return facts[part]; });
    if (parts.length) {
      const names = parts.map(function ([, key]) { return say(key); });
      lines.push(say("photoAlso", { list: new Intl.ListFormat(document.documentElement.lang).format(names) }));
    }
    if (!lines.length && !alone) lines.push(say(changed ? "photoMore" : "photoClean"));
    file.about.found.replaceChildren(...lines.map(function (line, i) { return make("li", i === 0 && facts.place ? "place" : "", line); }));
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  // With many photos, the button should not be far below. So only the first ones are listed.
  const MOST_ROWS = 6;
  let showAll = false;

  function draw(files) {
    if (!files.length) showAll = false;
    const useful = isUseful(files);
    files.forEach(function (file) { drawFound(file, !useful); });
    drawSum(files);
    const isLong = files.length > MOST_ROWS && !showAll;
    list.classList.toggle("short", isLong);
    moreButton.hidden = !isLong;
    moreButton.textContent = say("showAll", { n: files.length });
    limits.hidden = !useful;
    addButton.textContent = say(files.length ? "addPhotos" : "chooseFiles");
    return makePictureStrip(files, function (file) { return makePictureSheet(file.onPage, file.onPage); },
      // The marks keep the range left-to-right.
      function (from, to) { return "\u2066" + from + "\u2013" + to + "\u2069"; });
  }

  function drawSum(files) {
    const open = files.filter(function (file) { return file.state === "ready"; });
    sum.hidden = !open.length;
    if (!open.length) return;
    if (!isUseful(files)) {
      sum.textContent = say("sumPhotosClean", { n: files.length });
      return;
    }
    const placed = open.filter(function (file) { return file.photo.facts.place; }).length;
    const places = files.length > 1 && placed ? say("sumPlaces", { n: placed, total: files.length }) + " " : "";
    sum.textContent = places + say("sumPhotos", { n: files.length });
  }

  // Is there anything to take out? A photo that is still being opened may have something.
  function isUseful(files) {
    return files.some(function (file) { return file.state !== "ready" || file.photo.changed; });
  }

  // ---------------------------------------------------------------------------
  // 3. Saving
  // ---------------------------------------------------------------------------

  // "IMG_1.jpeg" gives "IMG_1-new.jpg". In a ZIP, no two files can have the same name, and some
  // devices see no difference between "a" and "A".
  function nameFor(file, taken) {
    const base = baseName(file.name, "photo") + "-new", end = file.photo.kind === "PNG" ? ".png" : ".jpg";
    let name = base + end;
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = base + "-" + i + end;
    taken.add(name.toLowerCase());
    return name;
  }

  async function save(files) {
    const taken = new Set();
    const made = files.map(function (file) { return [nameFor(file, taken), file.made]; });
    if (made.length === 1) return { bytes: made[0][1], name: made[0][0], photos: 1 };
    return { bytes: await window.PdfWork.makeZip(made), name: "photos-new.zip", photos: made.length };
  }

  // ---------------------------------------------------------------------------
  // 4. Start
  // ---------------------------------------------------------------------------

  const screen = App.startFileList("photos", {
    section: find("part"),
    least: 1,
    unordered: true,
    texts: { working: "savingDetails", failed: "errorPhotos" },
    choose: function (sources) { App.sortDetails(sources); },
    newFile: newPhoto,
    open: openPhoto,
    drawStrip: draw,
    // Screen readers hear what was found in general. The list has the rest.
    added: function () { said.textContent += " " + sum.textContent; },
    isUseful,
    make: save,
    ready: function ({ photos, size }) {
      const text = photos === 1
        ? say("photoReady", { size: sizeText(size) })
        : say("zipReady", { pdfs: say("photos", { n: photos }), size: sizeText(size) });
      return text + " " + say("photosGone", { n: photos });
    },
  });

  moreButton.addEventListener("click", function () {
    showAll = true;
    screen.draw();
    screen.files[MOST_ROWS].row.querySelector(".remove").focus(); // the button is gone now
  });

  // ---------------------------------------------------------------------------
  // 5. Sorting
  // ---------------------------------------------------------------------------

  const parts = {
    details: { el: document.getElementById("details-part"), screen: App.detailsScreen },
    photos: { el: find("part"), screen },
  };

  // Tells what a file is by its content, whatever its name says: "PDF", a kind of image, "" for
  // anything else, or null when it can't be read.
  async function findKind(source) {
    try {
      const start = new Uint8Array(await source.slice(0, 1024).arrayBuffer());
      const isPdf = new TextDecoder("latin1").decode(start).includes("%PDF-");
      // Some old PDFs have more in front. The PDF screen finds out.
      return window.ImageWork.tools.findKind(start) || (isPdf || /\.pdf$/i.test(source.name) ? "PDF" : "");
    } catch (error) {
      return null;
    }
  }

  // Gives the chosen files to the screen they belong to, and shows that one. When no file can be used,
  // the screen that shows now stays.
  App.sortDetails = async function (sources) {
    const kinds = await Promise.all(sources.map(findKind));
    const photos = [], pdfs = [], errors = [];
    sources.forEach(function (source, i) {
      const kind = kinds[i], name = source.name;
      if (kind === "JPG" || kind === "PNG") photos.push(source);
      else if (kind === "PDF") pdfs.push(source);
      else errors.push(kind ? ["errorOtherImage", { name, kind }] : [kind === null ? "errorUnreadable" : "errorNotDetails", { name }]);
    });
    if (photos.length && pdfs.length) errors.push(["errorMixed"]);

    const from = parts.photos.el.hidden ? "details" : "photos";
    const to = photos.length ? "photos" : pdfs.length ? "details" : from;
    if (to !== from) {
      const hadFocus = parts[from].el.contains(document.activeElement);
      parts[from].screen.close();
      for (const name in parts) parts[name].el.hidden = name !== to;
      if (hadFocus) parts[to].screen.focus();
    }
    parts[to].screen.take(photos.length ? photos : pdfs, errors);
  };
})();
