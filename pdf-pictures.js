// PDF & Image Toolbox: pictures of the pages of a PDF, drawn by Mozilla's pdf.js. No interface code here.
// pdf-work.js opens and changes PDFs, but can't show them.
//
// 1. Library   starting pdf.js, also when the app was opened from the folder
// 2. Pictures  opening a PDF and drawing its pages
// 3. Saving    pages as JPG or PNG

(function () {
  "use strict";

  const { load, problem } = window.PdfWork;

  // ---------------------------------------------------------------------------
  // 1. Library
  // ---------------------------------------------------------------------------

  // pdf.js only comes as modules, and Chromium doesn't load modules from a folder. So lib/pdfjs.js is a
  // plain script that has them as texts, and each becomes an address of its own here.
  let library = null;
  function loadLibrary() {
    if (!library) {
      library = startLibrary().catch(function (error) {
        library = null; // it can be tried again
        throw error;
      });
    }
    return library;
  }

  async function startLibrary() {
    const files = await load("lib/pdfjs.js", "PdfJsFiles");
    const address = function (script) { return URL.createObjectURL(new Blob([script], { type: "text/javascript" })); };
    const Lib = await import(address(files["pdf.min.mjs"].replace("window.requestAnimationFrame(", "window.PdfPictures.nextFrame(")));
    return { Lib, files, workerAddress: address(asPlainScript(files["pdf.worker.min.mjs"])) };
  }

  // The part that reads the PDF runs beside the page, in a worker. From a folder, Chromium only allows
  // a worker that is a plain script. This file needs only two changes for that: it uses nothing
  // of what makes it a module. Check this when updating the library.
  function asPlainScript(module) {
    return '"use strict";' + module.replaceAll("import.meta.url", "self.location.href").replace(/export\s*\{\s*WorkerMessageHandler\s*\};?\s*$/, "");
  }

  function startWorker(address) {
    return new Promise(function (done, failed) {
      const worker = new Worker(address);
      worker.onmessage = function () { done(worker); }; // the library says that it's ready
      worker.onerror = function () { failed(problem("noLibrary")); };
    });
  }

  // Between its steps, the library waits for the next frame of the screen. A tab in the background gets none, so
  // it would only go on when the user comes back. This doesn't wait there.
  function nextFrame(run) {
    let id = 0;
    const once = function () {
      cancelAnimationFrame(id);
      document.removeEventListener("visibilitychange", once);
      run();
    };
    if (document.hidden) {
      Promise.resolve().then(once);
    } else {
      id = requestAnimationFrame(once);
      document.addEventListener("visibilitychange", once);
    }
    return id;
  }

  function fromBase64(text) {
    return Uint8Array.from(atob(text), function (letter) { return letter.charCodeAt(0); });
  }

  // ---------------------------------------------------------------------------
  // 2. Pictures
  // ---------------------------------------------------------------------------

  // A scanned page has up to 35 million pixels. The library makes images larger than this smaller before it draws them.
  // That's faster, and takes far less memory, which phones don't have.
  const MOST_PIXELS = 1e6;

  // Opens a PDF for drawing. The source is the file itself (a File or Blob), and only the parts that are
  // needed are read, so a large PDF isn't in memory once more. Gives:
  //   count                  how many pages the library sees
  //   draw(number, longest)  gives a canvas with this page, the way it's seen in the PDF. The longest
  //                          side has this many pixels. It can also be a function that gets the page's
  //                          { width, height } and gives the number
  //   lacksText()            is there text on the pages drawn so far that this app can't show?
  //   close()                stops, and frees the memory
  // "mostPixels" is for images on the pages: larger pictures of pages need more than the small ones.
  async function openPictures(source, password, mostPixels = MOST_PIXELS) {
    const { Lib, files, workerAddress } = await loadLibrary();
    const worker = await startWorker(workerAddress);

    let giveUp;
    const broken = new Promise(function (_, failed) { giveUp = failed; });
    broken.catch(function () {});

    const range = new Lib.PDFDataRangeTransport(source.size, null);
    range.requestDataRange = async function (from, to) {
      try {
        range.onDataRange(from, new Uint8Array(await source.slice(from, to).arrayBuffer()));
      } catch (error) {
        giveUp(problem("unreadable")); // the file was moved or deleted
      }
    };

    // The library asks for the decoders of scanned pages, and for two fonts with symbols, such as the check marks
    // of forms. It takes other fonts that aren't in the PDF from the device, so the text can look a bit different.
    // The tables for Chinese, Japanese and Korean fonts are not included. Without them, such text is missing.
    let lacksText = false;
    class Extras {
      async fetch({ kind, filename }) {
        if (Object.hasOwn(files, filename)) return fromBase64(files[filename]);
        if (kind === "cMapUrl") lacksText = true;
        throw new Error("not included: " + filename);
      }
    }

    const task = Lib.getDocument({
      range, password, worker: new Lib.PDFWorker({ port: worker }),
      disableAutoFetch: true, disableStream: true, useWorkerFetch: false, BinaryDataFactory: Extras,
      canvasMaxAreaInBytes: mostPixels * 4,
      verbosity: Lib.VerbosityLevel.ERRORS,
    });
    const close = function () {
      giveUp(problem("closed"));
      worker.terminate();
      task.destroy().catch(function () {});
    };

    let doc;
    try {
      doc = await Promise.race([task.promise, broken]);
    } catch (error) {
      close();
      throw error;
    }

    // Some programs fill in a form without drawing the new text. PDF viewers draw it themselves then, but the library
    // only does that when it gets the text from the page.
    async function fillFields(page) {
      for (const { id, fieldType, fieldValue, hasAppearance } of await page.getAnnotations()) {
        const isText = fieldType === "Tx" || fieldType === "Ch"; // typed, or chosen from a list
        if (isText && !hasAppearance && fieldValue?.length) doc.annotationStorage.setValue(id, { value: fieldValue });
      }
    }

    async function draw(number, longest) {
      const page = await doc.getPage(number);
      const shape = page.getViewport({ scale: 1 });
      const wanted = typeof longest === "function" ? longest(shape) : longest;
      const viewport = page.getViewport({ scale: wanted / Math.max(shape.width, shape.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      // The library uses the same settings, but would make the canvas opaque. Then a canvas that is too large for
      // the device couldn't be told from a black page.
      canvas.getContext("2d", { willReadFrequently: true });
      try {
        await fillFields(page);
        await page.render({ canvas, viewport, annotationMode: Lib.AnnotationMode.ENABLE_STORAGE }).promise;
      } finally {
        page.cleanup();
      }
      return canvas;
    }

    return {
      count: doc.numPages, close, lacksText: function () { return lacksText; },
      draw: function (number, longest) { return Promise.race([draw(number, longest), broken]); },
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Saving
  // ---------------------------------------------------------------------------

  const MOST_SHARP = 16e6; // pixels of an image on a page. Scans with more hardly look better, and take twice as long
  const MOST_SAVING = 2;   // drawn pages that are saved at the same time. More would take too much memory on phones

  // Turns pages into images. "numbers" are the pages, "longest" is as in draw(), and "kind" is "JPG" or "PNG". Gives { images, lacksText }, with
  // { blob, shape } for each page, where "shape" is the size of the page. onStep(n) is called before each, and now and then while
  // one is drawn: a few pages take very long, and when it fails, everything stops. The error for a page that doesn't work has
  // its number as "page".
  async function savePages(source, password, { numbers, longest, kind, quality }, onStep) {
    const nameIt = function (page) { return function (error) { throw Object.assign(problem(error.code), { page }); }; };
    const images = [], saving = []; // the oldest first
    const pictures = await window.PdfPictures.openPictures(source, password, MOST_SHARP); // tests.js can put another one there
    try {
      for (const number of numbers) {
        await onStep(images.length + saving.length + 1);
        let shape;
        const drawn = pictures.draw(number, function (page) { shape = { width: page.width, height: page.height }; return longest(shape); }).catch(nameIt(number));
        const canvas = await stepWhile(drawn, function () { return onStep(images.length + saving.length + 1); });
        // Saving takes longer than drawing, but the browser does it beside the page. So it goes on with the next one.
        const saved = window.ResizeWork.savePage(canvas, kind, quality).then(function (blob) { return { blob, shape }; }, nameIt(number));
        saved.catch(function () {}); // it's looked at below
        saving.push(saved);
        if (saving.length > MOST_SAVING) images.push(await saving.shift());
      }
      while (saving.length) images.push(await saving.shift());
      return { images, lacksText: pictures.lacksText() };
    } finally {
      pictures.close();
    }
  }

  // Waits for some work, and calls step() now and then. Fails when one of the two does.
  const OFTEN = 300; // milliseconds
  async function stepWhile(work, step) {
    let isDone = false;
    const steps = (async function () {
      while (!isDone) {
        await new Promise(function (go) { setTimeout(go, OFTEN); });
        if (!isDone) await step();
      }
      return work;
    })();
    steps.catch(function () {}); // when the work failed first
    try { return await Promise.race([work, steps]); } finally { isDone = true; }
  }

  window.PdfPictures = { loadLibrary, openPictures, savePages, nextFrame };
})();
