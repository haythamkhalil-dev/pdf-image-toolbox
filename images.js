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
  const { make, makeSmall, makePictureStrip, makePictureSheet, newFile, baseName, wrongKind } = App.shared;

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
      file.small = await makeSmall(file.image.preview);
    } catch (error) {
      file.kind = error.kind;
      return { notImage: "errorNotImage", otherImage: wrongKind(error.kind) }[error.code] || "errorDamaged";
    }
    if (file.image.incomplete) file.notes = ["cut"];
    file.state = "ready";
    drawPictures(file);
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

  const options = document.getElementById("images-options");
  function pageSize() { return options.querySelector("input:checked").value; }

  function tellRange(from, to) { return say("pageRange", { n: to - from + 1, from: from, to: to }); }

  // The page as it will be in the PDF, with the picture on it.
  function makePage(file) {
    const page = Work.placeImage(file.image, pageSize());
    file.onPage.style.width = (page.across / page.width * 100).toFixed(1) + "%";
    file.onPage.style.height = (page.down / page.height * 100).toFixed(1) + "%";
    return makePictureSheet(page, file.onPage);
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
    drawStrip: function (files) { return makePictureStrip(files, makePage, tellRange); },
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
