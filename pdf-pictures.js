// PDF & Image Toolbox: pictures of the pages of a PDF, drawn by Mozilla's pdf.js. No interface code here.
// pdf-work.js opens and changes PDFs, but can't show them.
//
// 1. Library   starting pdf.js, also when the app was opened from the folder
// 2. Pictures  opening a PDF and drawing its pages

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
    const Lib = await import(address(files["pdf.min.mjs"]));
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

  function fromBase64(text) {
    return Uint8Array.from(atob(text), function (letter) { return letter.charCodeAt(0); });
  }

  // ---------------------------------------------------------------------------
  // 2. Pictures
  // ---------------------------------------------------------------------------

  // A scanned page has up to 35 million pixels. The library makes images larger than this smaller before it draws them.
  // That's faster, and takes far less memory, which phones don't have.
  const MOST_BYTES = 4 * 1e6; // 1 million pixels

  // Opens a PDF for drawing. The source is the file itself (a File or Blob), and only the parts that are
  // needed are read, so a large PDF isn't in memory once more. Gives:
  //   count                  how many pages the library sees
  //   draw(number, longest)  gives a canvas with this page, the way it's seen in the PDF. The longest
  //                          side has this many pixels
  //   close()                stops, and frees the memory
  async function openPictures(source, password) {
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

    // The library asks for the decoders of scanned pages. Everything else it can ask for, such as fonts
    // that a PDF should have in it but doesn't, it can do without: the text just looks a bit different.
    class Extras {
      async fetch({ filename }) {
        if (!Object.hasOwn(files, filename)) throw new Error("not included: " + filename);
        return fromBase64(files[filename]);
      }
    }

    const task = Lib.getDocument({
      range, password, worker: new Lib.PDFWorker({ port: worker }),
      disableAutoFetch: true, disableStream: true, useWorkerFetch: false, BinaryDataFactory: Extras,
      canvasMaxAreaInBytes: MOST_BYTES,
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

    async function draw(number, longest) {
      const page = await doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: longest / Math.max(width, height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      try {
        await page.render({ canvas, viewport }).promise;
      } finally {
        page.cleanup();
      }
      return canvas;
    }

    return {
      count: doc.numPages, close,
      draw: function (number, longest) { return Promise.race([draw(number, longest), broken]); },
    };
  }

  window.PdfPictures = { loadLibrary, openPictures };
})();
