// PDF & Image Toolbox: the Images to PDF screen. image-work.js reads the images and makes the PDF, and
// file-list.js has the list of files and the buttons, the same as in Merge.
//
// 1. Images   reading them, and a small picture of each
// 2. Drawing  showing every page the way it will be
// 3. Start

(function () {
  "use strict";

  // tests.html has no Images screen, so nothing starts there.
  if (!document.getElementById("images-files")) return;

  const App = window.Toolbox;
  const say = App.say;
  const Work = window.ImageWork;
  const { make, makeSheetRow, makeSkipped, makeUnknownSheet, newFile, baseName } = App.shared;

  // ---------------------------------------------------------------------------
  // 1. Images
  // ---------------------------------------------------------------------------

  // Besides what newFile() gives, an image has "image" (see image-work.js), "small" (a small
  // copy of the picture) and two canvases that show it: on its page and in the list.
  function newImage(source) {
    const file = newFile(source);
    file.onPage = make("canvas");
    file.about.picture = make("canvas", "picture");
    return file;
  }

  async function openImage(file, source) {
    let bytes;
    try {
      bytes = new Uint8Array(await source.arrayBuffer());
    } catch (error) {
      return "errorUnreadable";
    }
    try {
      file.image = await Work.openImage(bytes);
      file.small = await makeSmall(file.image);
    } catch (error) {
      file.kind = error.kind;
      return { notImage: "errorNotImage", otherImage: "errorOtherImage" }[error.code] || "errorDamaged";
    }
    if (file.image.incomplete) file.notes = ["cut"];
    file.state = "ready";
    drawPictures(file);
  }

  // Photos are far too large to show many of them at once. This also finds out whether the
  // browser can read the picture at all.
  const SMALL = 360; // the longest side, in pixels
  async function makeSmall(image) {
    const full = await createImageBitmap(image.preview);
    const scale = Math.min(1, SMALL / Math.max(full.width, full.height));
    const small = make("canvas");
    small.width = Math.max(1, Math.round(full.width * scale));
    small.height = Math.max(1, Math.round(full.height * scale));
    const pen = small.getContext("2d");
    pen.imageSmoothingQuality = "high";
    pen.drawImage(full, 0, 0, small.width, small.height);
    full.close();
    return small;
  }

  // Draws the small picture the right way up. makeImagePdf() does the same in the PDF.
  function drawPictures(file) {
    const { small, image } = file;
    const sideways = image.turns % 2 === 1;
    for (const canvas of [file.onPage, file.about.picture]) {
      canvas.width = sideways ? small.height : small.width;
      canvas.height = sideways ? small.width : small.height;
      const pen = canvas.getContext("2d");
      pen.fillStyle = "white"; // behind see-through pictures, as in the PDF
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.translate(canvas.width / 2, canvas.height / 2);
      pen.rotate(image.turns * Math.PI / 2);
      if (image.mirrored) pen.scale(-1, 1);
      pen.drawImage(small, -small.width / 2, -small.height / 2);
    }
  }

  // A quarter to the right. Phones often get this wrong for a paper that lies on a table.
  function rotate(file) {
    if (file.state !== "ready") return;
    screen.changed();
    file.image.turns = (file.image.turns + 1) % 4;
    drawPictures(file);
    screen.draw();
    screen.tell("rotated", { name: file.name });
  }

  // ---------------------------------------------------------------------------
  // 2. Drawing
  // ---------------------------------------------------------------------------

  // Pages in the strip: the first ones, a count, and the last one.
  const MOST_PAGES = 12;

  const options = document.getElementById("images-options");
  function pageSize() { return options.querySelector("input:checked").value; }

  function drawStrip(files) {
    files.forEach(function (file, i) {
      const pointed = file.group.classList.contains("pointed");
      file.group.className = "group" + (pointed ? " pointed" : "");
      file.group.replaceChildren(file.image ? makePage(file) : makeUnknownSheet(), makeCaption(make("b", "", String(i + 1))));
    });
    const groups = files.map(function (file) { return file.group; });
    if (files.length <= MOST_PAGES) return groups;

    const from = MOST_PAGES - 1, to = files.length - 1; // numbers of the pages left out
    const sheets = makeSheetRow();
    sheets.append(makeSkipped(to - from + 1));
    const skipped = make("li", "group", sheets);
    skipped.append(makeCaption(say("pageRange", { n: to - from + 1, from: from, to: to })));
    return [...groups.slice(0, MOST_PAGES - 2), skipped, groups[groups.length - 1]];
  }
  function makeCaption(content) { return make("span", "caption", content); }

  // The page as it will be in the PDF, with the picture on it.
  function makePage(file) {
    const page = Work.placeImage(file.image, pageSize());
    const longest = Math.max(page.width, page.height);
    const sheet = make("i", "", file.onPage);
    sheet.style.setProperty("--w", (page.width / longest).toFixed(3));
    sheet.style.setProperty("--h", (page.height / longest).toFixed(3));
    file.onPage.style.width = (page.across / page.width * 100).toFixed(1) + "%";
    file.onPage.style.height = (page.down / page.height * 100).toFixed(1) + "%";
    const sheets = makeSheetRow();
    sheets.append(sheet);
    return sheets;
  }

  // ---------------------------------------------------------------------------
  // 3. Start
  // ---------------------------------------------------------------------------

  const screen = App.startFileList("images", {
    least: 1,
    texts: { working: "makingPdf", failed: "errorImages" },
    newFile: newImage,
    buttons: { rotate },
    open: openImage,
    drawStrip,
    make: async function (files) {
      const images = files.map(function (file) { return file.image; });
      const name = files.length === 1 ? baseName(files[0].name, "image") : "images";
      return { bytes: Work.makeImagePdf(images, pageSize()), name: name + ".pdf", pages: files.length };
    },
  });

  options.addEventListener("change", function () {
    screen.changed();
    screen.draw();
  });
})();
