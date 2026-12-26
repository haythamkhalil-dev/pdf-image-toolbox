// PDF & Image Toolbox: the work on the PDFs themselves. No interface code here.
//
// 1. Libraries  loading them from lib/ the first time they're needed
// 2. Opening    reading a PDF, and finding what the user should know about it
// 3. Building   making one PDF out of several, or out of some pages
// 4. Cleaning   removing what programs and cameras left on pages and in photos
// 5. Steps      reading the drawing instructions of a page
// 6. ZIP        putting several PDFs in one file
//
// The library's own copyPages() copies what a page looks like, but breaks links between
// pages and drops bookmarks, form fields and layers. buildPdf() keeps them.

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Libraries
  // ---------------------------------------------------------------------------

  const loading = {};

  // Loads a script the first time, and gives the global variable it makes. A failed load can
  // be tried again. prepare() is called once, before anyone uses it.
  function load(src, variable, prepare) {
    if (!loading[src]) {
      loading[src] = new Promise(function (done, failed) {
        const script = document.createElement("script");
        script.src = src;
        script.onload = function () {
          if (prepare) prepare(window[variable]);
          done(window[variable]);
        };
        script.onerror = function () {
          delete loading[src];
          script.remove();
          failed(problem("noLibrary"));
        };
        document.head.append(script);
      });
    }
    return loading[src];
  }
  function loadLibrary() {
    return load("lib/pdf-lib.min.js", "PDFLib", function (Lib) {
      fixStreamEnds(Lib);
      readOpenParts(Lib);
      saveQuickly(Lib);
    });
  }

  // Some programs, such as LibreOffice, write the length of a stream (text, an image) after it.
  // The library then looks for its end, and takes a last byte that looks like a line break for
  // one. In a locked PDF that can cost the last words of a page. So compare with the length.
  // This is internal to the library: check it when updating it.
  function fixStreamEnds(Lib) {
    const parser = Lib.PDFObjectParser.prototype;
    const findEnd = parser.findEndOfStreamFallback;
    parser.findEndOfStreamFallback = function (position) {
      const start = this.bytes.offset();
      const end = findEnd.call(this, position);
      const next = String.fromCharCode(...this.bytes.slice(end, end + 100));
      const found = next.match(/^\s*endstream\s+endobj\s+\d+\s+\d+\s+obj\s+(\d+)\s+endobj/);
      const lost = found ? Number(found[1]) - (end - start) : 0;
      return lost === 1 || lost === 2 ? end + lost : end;
    };
  }

  // Some streams of a locked PDF aren't encrypted, but the library decrypts all of them, and gets nonsense. One is the list of objects, which
  // newer programs write as a stream. It also says where the title and the author are, so those got lost. The other one is the longer
  // list of details (XMP), if the file says so. This reads them again as they are.
  // This is internal to the library too.
  function readOpenParts(Lib) {
    const parser = Lib.PDFObjectParser.prototype, name = Lib.PDFName.of;
    const parse = parser.parseDictOrStream;
    parser.parseDictOrStream = function (ref) {
      const start = this.bytes.offset(), lock = this.cryptoFactory;
      const thing = parse.call(this, ref);
      if (!lock || !ref || !(thing instanceof Lib.PDFRawStream)) return thing;
      const type = thing.dict.get(name("Type"));
      const isOpen = type === name("XRef") || (type === name("Metadata") && lock.algorithm >= 4 && !lock.encryptMetadata) || leavesOut(thing.dict);
      if (!isOpen) return thing;
      this.bytes.moveTo(start);
      const open = parse.call(this); // without a number, nothing is decrypted
      dropExceptions(Lib, open.dict);
      return open;
    };
    // The filter "Crypt" without the name of another way to encrypt means that there is none.
    function leavesOut(dict) {
      const [filters, settings] = readFilters(Lib, dict), at = filters.indexOf(name("Crypt"));
      const way = settings[at] instanceof Lib.PDFDict && settings[at].get(name("Name"));
      return at >= 0 && (!way || way === name("Identity"));
    }
  }

  // Such a stream isn't different from the others once it's read.
  function dropExceptions(Lib, dict) {
    const { PDFName, PDFNull } = Lib, [filters, settings] = readFilters(Lib, dict), exception = PDFName.of("Crypt");
    if (!filters.includes(exception)) return;
    const kept = filters.map(function (filter, i) { return [filter, settings[i] || PDFNull]; }).filter(function ([filter]) { return filter !== exception; });
    dict.set(PDFName.of("Filter"), dict.context.obj(kept.map(function (pair) { return pair[0]; })));
    dict.set(PDFName.of("DecodeParms"), dict.context.obj(kept.map(function (pair) { return pair[1]; })));
  }

  // When saving, the library makes a list of all objects, and looks through the whole list for each one it adds. With
  // 65,000 objects that took 30 seconds. They come in order, so it's enough to look at the last one.
  // This is internal to the library too.
  function saveQuickly(Lib) {
    const table = Lib.PDFCrossRefStream.prototype;
    const { appendEntry } = table;
    table.appendEntry = function (entry) {
      const last = this.entries[this.entries.length - 1];
      if (last && last.ref.objectNumber > entry.ref.objectNumber) appendEntry.call(this, entry);
      else this.entries.push(entry);
    };
  }

  function pause() { return new Promise(function (done) { setTimeout(done, 0); }); }

  // An error with a code. The interface turns the code into words.
  function problem(code) {
    const error = new Error(code);
    error.code = code;
    return error;
  }

  // ---------------------------------------------------------------------------
  // 2. Opening
  // ---------------------------------------------------------------------------

  // Gives { doc, pages, notes, password }: the open PDF, the size of each page as it's seen, and codes
  // for what the user should know. Otherwise fails with one of these codes:
  // "noLibrary", "notPdf", "damaged", "locked" or "wrongPassword".
  // The password is part of the result, because it can be another one than the one that was typed.
  async function openPdf(bytes, password) {
    const Lib = await loadLibrary();
    let doc;
    try {
      // An empty password opens PDFs that only limit printing or editing.
      doc = await Lib.PDFDocument.load(bytes, {
        password: password || "", updateMetadata: false, parseSpeed: Lib.ParseSpeeds.Fast,
      });
    } catch (error) {
      if (error instanceof Lib.MissingPDFHeaderError) throw problem("notPdf");
      if (error.message === "NEEDS PASSWORD") throw problem("locked");
      if (error.message === "Password incorrect") {
        const plain = plainPassword(password);
        if (plain && plain !== password) return openPdf(bytes, plain);
        throw problem(password ? "wrongPassword" : "locked");
      }
      throw problem("damaged");
    }

    let pages, notes;
    try {
      separateTwins(Lib, doc);
      pages = doc.getPages().map(pageShape);
      notes = findNotes(Lib, doc);
    } catch (error) {
      throw problem("damaged");
    }
    if (!pages.length) throw problem("damaged");
    return { doc, pages, notes, password };
  }

  // The same password can be stored in several ways, such as "\u00e9" as one letter or as two, and copied text can have invisible marks
  // for its direction in it. The rules for PDFs (RFC 4013) say which way counts. Not all programs follow them.
  function plainPassword(password = "") {
    return password.replace(/[\u00ad\u034f\u061c\u1806\u180b-\u180d\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufe00-\ufe0f\ufeff]/g, "")
      .replace(/[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, " ").normalize("NFKC");
  }

  // Some programs use one page in several places, such as an empty one. A change to it would show in all of them: two page
  // numbers on top of each other. So each place gets a page of its own.
  function separateTwins(Lib, doc) {
    const { PDFName, PDFDict, PDFArray, PDFRef, PDFPageLeaf } = Lib;
    const seen = new Set(), branches = [doc.catalog.Pages()];
    while (branches.length) {
      const kids = branches.pop().lookup(PDFName.of("Kids"));
      if (!(kids instanceof PDFArray)) continue;
      kids.asArray().forEach(function (ref, i) {
        const kid = doc.context.lookup(ref), isTwin = seen.has(kid);
        seen.add(kid);
        if (kid instanceof PDFPageLeaf) {
          if (isTwin && ref instanceof PDFRef) kids.set(i, doc.context.register(kid.clone()));
        } else if (kid instanceof PDFDict && !isTwin) {
          branches.push(kid);
        }
      });
    }
  }

  // Width and height after the page's own rotation.
  function pageShape(page) {
    const { width, height } = page.getCropBox();
    const sideways = Math.abs(page.getRotation().angle) % 180 === 90;
    return sideways ? { width: height, height: width } : { width, height };
  }

  function findNotes(Lib, doc) {
    const { PDFName, PDFDict, PDFNumber, PDFRef, PDFArray } = Lib;
    const notes = [];

    // The library skips what it can't read, so look for what is missing.
    const expected = doc.catalog.Pages().lookup(PDFName.of("Count"));
    const pages = doc.getPages();
    const isGone = function (value) { return value instanceof PDFRef && !doc.context.lookup(value); };
    const isCut = pages.some(function (page) {
      const contents = page.node.get(PDFName.of("Contents"));
      const parts = doc.context.lookup(contents);
      return isGone(contents) || (parts instanceof PDFArray && parts.asArray().some(isGone));
    });
    if (isCut || (expected instanceof PDFNumber && expected.asNumber() > pages.length)) notes.push("incomplete");

    if (doc.context.isDecrypted) notes.push("protected");

    const form = doc.catalog.lookup(PDFName.of("AcroForm"));
    if (form instanceof PDFDict && findSignatures(Lib, form.lookup(PDFName.of("Fields")), null, new Set())) {
      notes.push("signed");
    }

    const names = doc.catalog.lookup(PDFName.of("Names"));
    if (names instanceof PDFDict && names.lookup(PDFName.of("EmbeddedFiles"))) notes.push("attachments");
    return notes;
  }

  function findSignatures(Lib, fields, parentType, seen) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    if (!(fields instanceof PDFArray) || seen.has(fields)) return false;
    seen.add(fields);
    for (let i = 0; i < fields.size(); i++) {
      const field = fields.lookup(i);
      if (!(field instanceof PDFDict)) continue;
      const type = field.lookup(PDFName.of("FT")) || parentType;
      if (type === PDFName.of("Sig") && field.lookup(PDFName.of("V"))) return true;
      if (findSignatures(Lib, field.lookup(PDFName.of("Kids")), type, seen)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // 3. Building
  // ---------------------------------------------------------------------------

  // Joins open PDFs, in order, and gives the bytes of the new one. onStep(i) is called before
  // file i is added, and once more, with docs.length, before the result is put together.
  function joinPdfs(docs, onStep) {
    return buildPdf(docs.map(function (doc) { return { doc }; }), onStep);
  }

  // Gives the bytes of a new PDF with some pages of an open one, in this order: takePages(doc, [1, 2, 5]).
  // Each page can be in it once. Nothing of the other pages goes along, not even hidden.
  // "turns" says how far to turn a page to the right, in quarters: { 5: 1 }. The others stay as they are.
  function takePages(doc, numbers, turns) {
    return buildPdf([{ doc, numbers, turns }], function () {});
  }

  // Each part is { doc, numbers, turns }: an open PDF and the pages to take, or all without numbers.
  async function buildPdf(parts, onStep) {
    const Lib = await loadLibrary();
    const { PDFDocument, PDFObjectCopier, PDFPage } = Lib;
    // No title, author or dates: the result says nothing its pages don't.
    const out = await PDFDocument.create({ updateMetadata: false });
    const bookmarks = [];
    const forms = [];
    const layers = [];
    // In long PDFs, let the browser react now and then, so the page doesn't seem stuck. Not more often than needed: Split can
    // make hundreds of small PDFs.
    let paused = Date.now();
    const rest = async function () {
      if (Date.now() - paused <= 100) return;
      await pause();
      paused = Date.now();
    };

    for (let i = 0; i < parts.length; i++) {
      await onStep(i);
      const { doc, numbers, turns = {} } = parts[i];
      const copier = PDFObjectCopier.for(doc.context, out.context);
      const all = doc.getPages();
      const pages = numbers ? numbers.map(function (n) { return all[n - 1]; }) : all;

      // Tell the copier where every page will be before copying any of them. Links and
      // bookmarks then point to the new pages, not to hidden copies of the old ones.
      // traversedObjects is internal to the library: check this when updating it.
      for (const page of pages) copier.traversedObjects.set(page.ref, out.context.nextRef());
      leaveOutData(Lib, doc, copier, pages);
      if (numbers) leaveOutPages(Lib, doc, copier, pages);

      const source = { doc, copier, findTarget: targetFinder(Lib, doc) };
      for (const [at, page] of pages.entries()) {
        const ref = copier.traversedObjects.get(page.ref);
        const node = copier.copy(numbers ? trimPage(Lib, page.node, copier) : page.node);
        out.context.assign(ref, node);
        const added = PDFPage.of(node, ref, out);
        out.addPage(added);
        if (numbers && turns[numbers[at]]) turnPage(Lib, added, turns[numbers[at]]);
        fixAnnotations(Lib, node, source);
        await rest();
      }

      bookmarks.push(...copyBookmarks(Lib, source, Boolean(numbers)));
      forms.push(copyForm(Lib, doc, copier));
      layers.push(copyLayers(Lib, doc, copier));
    }

    addBookmarks(Lib, out, bookmarks);
    addForms(Lib, out, forms.filter(Boolean));
    addLayers(Lib, out, layers.filter(Boolean));

    await onStep(parts.length);
    for (const clean of [removeProgramData, removePageFiles, cleanPhotos, removeUnused]) {
      clean(Lib, out);
      await rest();
    }
    return out.save({ useObjectStreams: true, updateFieldAppearances: false, objectsPerTick: 1500 });
  }

  // A PDF only says how to turn a page: what is on it stays the same. An angle that isn't a quarter
  // is a mistake, and programs show such a page upright.
  function turnPage(Lib, page, quarters) {
    const { angle } = page.getRotation();
    const before = angle % 90 ? 0 : angle;
    page.setRotation(Lib.degrees((((before + quarters * 90) % 360) + 360) % 360));
  }

  // ---- Leaving things out ----

  // The copier follows every reference, so a single link or form field can bring along pages
  // nobody asked for. What is marked here becomes "null" (nothing) wherever it's mentioned.
  function leaveOut(Lib, copier, thing) {
    if (thing) copier.traversedObjects.set(thing, Lib.PDFNull);
  }

  function itemsOn(page) {
    const annotations = page.node.Annots();
    return annotations ? annotations.asArray() : [];
  }

  // What the result never has: the data of signatures (only valid in the PDF that was signed),
  // and accessibility tags, which hold the text of the whole PDF.
  function leaveOutData(Lib, doc, copier, pages) {
    const { PDFName, PDFDict } = Lib;
    leaveOut(Lib, copier, doc.context.trailerInfo.Root);
    leaveOut(Lib, copier, doc.catalog.get(PDFName.of("StructTreeRoot")));
    for (const page of pages) {
      for (const value of itemsOn(page)) {
        const item = doc.context.lookup(value);
        if (!(item instanceof PDFDict)) continue;
        leaveOutTags(Lib, copier, item);
        if (item.lookup(PDFName.of("Subtype")) !== PDFName.of("Widget") || !isSignature(Lib, item)) continue;
        for (const holder of [item, item.lookup(PDFName.of("Parent"))]) {
          if (holder instanceof PDFDict) leaveOut(Lib, copier, holder.get(PDFName.of("V")));
        }
      }
    }
  }

  // A link or bookmark can point to a tag as well as to a page.
  function leaveOutTags(Lib, copier, holder) {
    const action = holder.lookup(Lib.PDFName.of("A"));
    if (action instanceof Lib.PDFDict) leaveOut(Lib, copier, action.get(Lib.PDFName.of("SD")));
  }

  // The pages that weren't chosen, and the links, comments and form fields on them.
  function leaveOutPages(Lib, doc, copier, pages) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    const kept = new Set(pages.map(function (page) { return page.ref; }));
    for (const page of pages) {
      for (let item of itemsOn(page)) {
        // A form field can have parts on several pages. Keep what is above the part we need.
        while (item && !kept.has(item)) {
          kept.add(item);
          const field = doc.context.lookup(item);
          item = field instanceof PDFDict && field.get(PDFName.of("Parent"));
        }
      }
    }
    const check = function (thing) { if (!kept.has(thing)) leaveOut(Lib, copier, thing); };

    for (const page of doc.getPages()) {
      check(page.ref);
      if (!kept.has(page.ref)) itemsOn(page).forEach(check);
    }

    const seen = new Set();
    const checkFields = function (fields) {
      if (!(fields instanceof PDFArray) || seen.has(fields)) return;
      seen.add(fields);
      fields.asArray().forEach(function (value) {
        check(value);
        const field = doc.context.lookup(value);
        if (field instanceof PDFDict) checkFields(field.lookup(PDFName.of("Kids")));
      });
    };
    const form = doc.catalog.lookup(PDFName.of("AcroForm"));
    if (form instanceof PDFDict) checkFields(form.lookup(PDFName.of("Fields")));
  }

  // ---- Fonts and images ----

  // Many programs give all pages one shared list of fonts and images. Copied as it is, a PDF
  // of one page would still hold the images of all pages: a large file, and not what someone
  // expects who shares only that page. So each page gets its own list, of what it uses.
  function trimPage(Lib, page, copier) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    const trimmed = page.clone();
    // These lead to other pages: the order to read articles in, and the parts of a print job.
    for (const key of ["B", "DPart"]) trimmed.delete(PDFName.of(key));

    const name = PDFName.of("Resources");
    const resources = page.context.lookup(page.getInheritableAttribute(name));
    const contents = page.lookup(PDFName.of("Contents"));
    const streams = contents instanceof PDFArray
      ? contents.asArray().map(function (part) { return page.context.lookup(part); })
      : [contents];
    if (resources instanceof PDFDict) {
      trimmed.set(name, trimResources(Lib, copier, resources, streams.filter(Boolean)));
    }
    return trimmed;
  }

  // Gives the resources without what the streams (drawing instructions) don't mention. When in
  // doubt, everything stays.
  function trimResources(Lib, copier, resources, streams) {
    const { PDFName, PDFDict, PDFStream } = Lib;
    const own = PDFName.of("Resources");
    const groups = resources.entries().map(function ([kind]) { return [kind, resources.lookup(kind)]; })
      .filter(function (pair) { return pair[1] instanceof PDFDict; });

    const used = new Set();
    const waiting = streams.slice();
    while (waiting.length) {
      const names = namesIn(Lib, waiting.pop());
      if (!names) return resources;
      for (const name of names) {
        if (used.has(name)) continue;
        used.add(name);
        for (const [, group] of groups) {
          const thing = group.lookup(name);
          // Drawings without their own list use this one.
          if (thing instanceof PDFStream && !thing.dict.has(own) && isDrawing(thing.dict)) waiting.push(thing);
          if (thing instanceof PDFDict && thing.has(PDFName.of("CharProcs")) && !thing.has(own)) return resources;
        }
      }
    }
    function isDrawing(dict) {
      return dict.lookup(PDFName.of("Subtype")) === PDFName.of("Form") || dict.has(PDFName.of("PatternType"));
    }

    const trimmed = resources.clone();
    for (const [kind, group] of groups) {
      const less = group.clone();
      for (const [name, value] of group.entries()) {
        // Names such as DefaultRGB are used without being mentioned.
        if (used.has(name) || name.decodeText().startsWith("Default")) trimDrawing(Lib, copier, value);
        else less.delete(name);
      }
      trimmed.set(kind, less);
    }
    return trimmed;
  }

  // A drawing inside a page can have its own list, with the same trouble.
  function trimDrawing(Lib, copier, ref) {
    if (!(ref instanceof Lib.PDFRef) || copier.traversedObjects.has(ref)) return;
    const name = Lib.PDFName.of("Resources");
    const drawing = copier.src.lookup(ref);
    const resources = drawing instanceof Lib.PDFStream && drawing.dict.lookup(name);
    if (!(resources instanceof Lib.PDFDict)) return;
    const newRef = copier.dest.nextRef();
    copier.traversedObjects.set(ref, newRef); // first, because a drawing could contain itself
    const trimmed = drawing.clone();
    trimmed.dict.set(name, trimResources(Lib, copier, resources, [drawing]));
    copier.dest.assign(newRef, copier.copy(trimmed));
  }

  // Every /Name in a stream, or null if it can't be read. It may find a few too many, in text
  // or image data, which only means that something unused stays.
  function namesIn(Lib, stream) {
    if (!(stream instanceof Lib.PDFRawStream)) return null;
    const names = new Set();
    try {
      const bytes = Lib.decodePDFRawStream(stream).decode();
      let text = "";
      for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      for (const [, name] of text.matchAll(/\/([^\0\t\n\f\r ()<>[\]{}\/%]+)/g)) names.add(Lib.PDFName.of(name));
    } catch (error) {
      return null;
    }
    return names;
  }

  // A PDF keeps lists of named things, such as the targets of links ("Dests") and attached files
  // ("EmbeddedFiles"), as a tree. Gives all of them as [name, thing].
  function readNames(Lib, doc, kind) {
    const { PDFName, PDFDict, PDFArray, PDFString, PDFHexString } = Lib;
    const found = [];
    const names = doc.catalog.lookup(PDFName.of("Names"));
    const branches = [names instanceof PDFDict && names.lookup(PDFName.of(kind))];
    const seen = new Set();
    while (branches.length) {
      const branch = branches.pop();
      if (!(branch instanceof PDFDict) || seen.has(branch)) continue;
      seen.add(branch);
      const pairs = branch.lookup(PDFName.of("Names"));
      if (pairs instanceof PDFArray) {
        for (let i = 0; i + 1 < pairs.size(); i += 2) {
          const name = pairs.lookup(i);
          if (name instanceof PDFString || name instanceof PDFHexString) found.push([name.decodeText(), pairs.lookup(i + 1)]);
        }
      }
      const kids = branch.lookup(PDFName.of("Kids"));
      if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) branches.push(kids.lookup(i));
    }
    return found;
  }

  // ---- Links ----

  // A link names its target ("chapter2") or gives it directly: [page, position]. Names belong
  // to one PDF and could clash in the result, so they are replaced by the target itself.
  function targetFinder(Lib, doc) {
    const { PDFName, PDFDict, PDFArray, PDFString, PDFHexString } = Lib;
    let targets = null;

    function readTargets() {
      targets = new Map();
      const old = doc.catalog.lookup(PDFName.of("Dests"));
      if (old instanceof PDFDict) {
        for (const [name] of old.entries()) targets.set(name.decodeText(), old.lookup(name));
      }
      for (const [name, target] of readNames(Lib, doc, "Dests")) targets.set(name, target);
    }
    function isText(value) { return value instanceof PDFString || value instanceof PDFHexString; }

    return function (value) {
      let target = doc.context.lookup(value);
      if (target instanceof PDFName || isText(target)) {
        if (!targets) readTargets();
        target = targets.get(target.decodeText());
      }
      if (target instanceof PDFDict) target = target.lookup(PDFName.of("D"));
      return target instanceof PDFArray ? target : null;
    };
  }

  // Makes the target of "holder", a copied link or bookmark, point to its new page. Gives
  // false when it leads nowhere, for example to a page that was left out.
  function fixTarget(Lib, holder, source) {
    const { PDFName, PDFDict, PDFArray, PDFNumber } = Lib;
    const { doc, copier, findTarget } = source;
    let works = true;
    const fix = function (dict, key) {
      let target = dict.lookup(key);
      if (!target) return;
      if (!(target instanceof PDFArray)) {
        const found = findTarget(target);
        if (!found) { works = false; return; }
        target = copier.copy(found);
        dict.set(key, target);
      }
      if (!target.size()) return;
      // Some programs write a page's position instead of the page itself. It may be another now.
      const first = target.get(0);
      const page = first instanceof PDFNumber && doc.getPages()[first.asNumber()];
      if (page) target.set(0, copier.traversedObjects.get(page.ref));
      if (target.get(0) === Lib.PDFNull) works = false;
    };
    fix(holder, PDFName.of("Dest"));
    const action = holder.lookup(PDFName.of("A"));
    if (action instanceof PDFDict && action.lookup(PDFName.of("S")) === PDFName.of("GoTo")) {
      fix(action, PDFName.of("D"));
    }
    return works;
  }

  // "Annotations" are what lies on top of a page: links, comments, form fields, signatures.
  function fixAnnotations(Lib, page, source) {
    const { PDFName, PDFDict } = Lib;
    const annotations = page.Annots();
    if (!annotations) return;
    for (let i = annotations.size() - 1; i >= 0; i--) {
      const item = annotations.lookup(i);
      if (!(item instanceof PDFDict)) continue;
      const kind = item.lookup(PDFName.of("Subtype"));
      if (!fixTarget(Lib, item, source)) {
        if (kind === PDFName.of("Link")) {
          annotations.remove(i);
          continue;
        }
        item.delete(PDFName.of("A"));
      }
      if (kind !== PDFName.of("Widget")) continue;

      if (isSignature(Lib, item)) makeStamp(Lib, item);
      else dropEmptyKids(Lib, item);
    }
  }

  // A signature is only valid in the PDF that was signed. Keeps how it looks, without its data.
  function makeStamp(Lib, item) {
    const name = Lib.PDFName.of;
    const parent = item.lookup(name("Parent"));
    if (parent instanceof Lib.PDFDict) parent.delete(name("V"));
    for (const key of ["V", "FT", "T", "Ff", "Lock", "SV", "MK", "Parent"]) item.delete(name(key));
    item.set(name("Subtype"), name("Stamp"));
  }

  // Parts of a form field that were on a page left out.
  function dropEmptyKids(Lib, field) {
    for (let depth = 0; field instanceof Lib.PDFDict && depth < 50; depth++) {
      const kids = field.lookup(Lib.PDFName.of("Kids"));
      if (kids instanceof Lib.PDFArray) {
        for (let i = kids.size() - 1; i >= 0; i--) if (kids.get(i) === Lib.PDFNull) kids.remove(i);
      }
      field = field.lookup(Lib.PDFName.of("Parent"));
    }
  }

  // A field's type can be written on the field above it.
  function isSignature(Lib, field) {
    const { PDFName, PDFDict } = Lib;
    for (let depth = 0; field instanceof PDFDict && depth < 50; depth++) {
      const type = field.lookup(PDFName.of("FT"));
      if (type) return type === PDFName.of("Sig");
      field = field.lookup(PDFName.of("Parent"));
    }
    return false;
  }

  // ---- Bookmarks ----

  // Gives a list of { item, kids, open }, where item is the new bookmark, not linked up yet.
  // onlyUseful leaves out bookmarks that lead nowhere, unless there is a useful one below them.
  function copyBookmarks(Lib, source, onlyUseful) {
    const { doc, copier } = source;
    const { PDFName, PDFDict, PDFNumber } = Lib;
    const seen = new Set();

    function copyLevel(parent) {
      const level = [];
      let old = parent.lookup(PDFName.of("First"));
      while (old instanceof PDFDict && !seen.has(old)) {
        seen.add(old);
        const item = copier.dest.obj({});
        leaveOutTags(Lib, copier, old);
        for (const key of ["Title", "Dest", "A", "C", "F"]) {
          const value = old.get(PDFName.of(key));
          if (value) item.set(PDFName.of(key), copier.copy(value));
        }
        if (!fixTarget(Lib, item, source)) for (const key of ["Dest", "A"]) item.delete(PDFName.of(key));
        const kids = copyLevel(old);
        const count = old.lookup(PDFName.of("Count"));
        const useful = kids.length || item.has(PDFName.of("Dest")) || item.has(PDFName.of("A"));
        if (useful || !onlyUseful) level.push({ item, kids, open: count instanceof PDFNumber && count.asNumber() > 0 });
        old = old.lookup(PDFName.of("Next"));
      }
      return level;
    }

    const outlines = doc.catalog.lookup(PDFName.of("Outlines"));
    return outlines instanceof PDFDict ? copyLevel(outlines) : [];
  }

  function addBookmarks(Lib, out, bookmarks) {
    if (!bookmarks.length) return;
    const { PDFName, PDFNumber } = Lib;

    // Links one level together, and gives how many bookmarks it shows when open.
    function link(parent, parentRef, level) {
      const refs = level.map(function (mark) { return out.context.register(mark.item); });
      let shown = level.length;
      level.forEach(function (mark, i) {
        mark.item.set(PDFName.of("Parent"), parentRef);
        if (i > 0) mark.item.set(PDFName.of("Prev"), refs[i - 1]);
        if (i < refs.length - 1) mark.item.set(PDFName.of("Next"), refs[i + 1]);
        if (!mark.kids.length) return;
        const inside = link(mark.item, refs[i], mark.kids);
        // A negative count means closed.
        mark.item.set(PDFName.of("Count"), PDFNumber.of(mark.open ? inside : -inside));
        if (mark.open) shown += inside;
      });
      parent.set(PDFName.of("First"), refs[0]);
      parent.set(PDFName.of("Last"), refs[refs.length - 1]);
      return shown;
    }

    const root = out.context.obj({ Type: "Outlines" });
    const rootRef = out.context.register(root);
    root.set(PDFName.of("Count"), PDFNumber.of(link(root, rootRef, bookmarks)));
    out.catalog.set(PDFName.of("Outlines"), rootRef);
  }

  // ---- Form fields ----

  function copyForm(Lib, doc, copier) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    const form = doc.catalog.lookup(PDFName.of("AcroForm"));
    if (!(form instanceof PDFDict)) return null;
    const fields = form.lookup(PDFName.of("Fields"));
    if (!(fields instanceof PDFArray)) return null;

    // Signatures became stamps (see fixAnnotations), so they are no longer fields.
    const refs = [];
    for (let i = 0; i < fields.size(); i++) {
      const field = fields.lookup(i);
      if (!(field instanceof PDFDict) || isSignature(Lib, field)) continue;
      const copied = copier.copy(fields.get(i));
      if (copied !== Lib.PDFNull) refs.push(copied); // else it was on a page left out
    }
    if (!refs.length) return null;

    const copied = { refs };
    for (const key of ["DR", "DA", "Q", "NeedAppearances"]) {
      const value = form.lookup(PDFName.of(key));
      if (value) copied[key] = copier.copy(value);
    }
    return copied;
  }

  function addForms(Lib, out, forms) {
    if (!forms.length) return;
    const { PDFName, PDFDict, PDFBool } = Lib;
    const form = out.context.obj({ Fields: [] });
    const fields = form.lookup(PDFName.of("Fields"));
    const setDefaults = function (holder, from) {
      for (const key of ["DA", "Q"]) if (from[key]) holder.set(PDFName.of(key), from[key]);
    };

    forms.forEach(function (from, i) {
      if (forms.length === 1) {
        for (const ref of from.refs) fields.push(ref);
        setDefaults(form, from);
      } else {
        // Fields with the same name share one value: filling in "name" in the first file would
        // change it in the second. A group per file keeps them apart.
        const group = out.context.obj({ Kids: from.refs });
        group.set(PDFName.of("T"), Lib.PDFString.of("file" + (i + 1)));
        setDefaults(group, from);
        const groupRef = out.context.register(group);
        for (const ref of from.refs) out.context.lookup(ref).set(PDFName.of("Parent"), groupRef);
        fields.push(groupRef);
      }
      if (from.NeedAppearances === PDFBool.True) form.set(PDFName.of("NeedAppearances"), PDFBool.True);
      if (from.DR instanceof PDFDict) addResources(form, from.DR);
    });
    out.catalog.set(PDFName.of("AcroForm"), out.context.register(form));

    // Shared fonts, by name. Forms use the same few names for the same standard fonts.
    function addResources(form, extra) {
      const key = PDFName.of("DR");
      if (!form.has(key)) form.set(key, out.context.obj({}));
      const all = form.lookup(key);
      for (const [kind] of extra.entries()) {
        const from = extra.lookup(kind);
        if (!(from instanceof PDFDict)) continue;
        if (!all.has(kind)) all.set(kind, out.context.obj({}));
        const to = all.lookup(kind);
        for (const [name, value] of from.entries()) if (!to.has(name)) to.set(name, value);
      }
    }
  }

  // ---- Layers ----

  // Some PDFs, such as maps and drawings, have layers that can be hidden. Without this list,
  // hidden layers would show.
  function copyLayers(Lib, doc, copier) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    const layers = doc.catalog.lookup(PDFName.of("OCProperties"));
    if (!(layers instanceof PDFDict)) return null;
    const settings = layers.lookup(PDFName.of("D"));
    const list = function (dict, key) {
      const value = dict instanceof PDFDict && dict.lookup(PDFName.of(key));
      return value instanceof PDFArray ? value.asArray() : [];
    };
    const all = list(layers, "OCGs");
    let hidden = list(settings, "OFF");
    if (settings instanceof PDFDict && settings.lookup(PDFName.of("BaseState")) === PDFName.of("OFF")) {
      const shown = list(settings, "ON");
      hidden = all.filter(function (layer) { return !shown.includes(layer); });
    }
    const copy = function (value) { return copier.copy(value); };
    return {
      OCGs: all.map(copy), OFF: hidden.map(copy),
      Order: list(settings, "Order").map(copy), AS: list(settings, "AS").map(copy),
    };
  }

  function addLayers(Lib, out, layers) {
    if (!layers.length) return;
    const join = function (key) { return layers.flatMap(function (from) { return from[key]; }); };
    out.catalog.set(Lib.PDFName.of("OCProperties"), out.context.obj({
      OCGs: join("OCGs"),
      D: { OFF: join("OFF"), Order: join("Order"), AS: join("AS") },
    }));
  }

  // ---------------------------------------------------------------------------
  // 4. Cleaning. These change an open PDF.
  // ---------------------------------------------------------------------------

  // Calls visit(dict, stream) for every dictionary the PDF uses. When it belongs to a stream,
  // that comes along. Gives the refs of all objects that are in use.
  function visitAll(Lib, doc, visit) {
    const { PDFRef, PDFDict, PDFArray, PDFStream, PDFInvalidObject } = Lib;
    const { Root, Info, ID } = doc.context.trailerInfo;
    const used = new Set();
    const waiting = [Root, Info, ID];
    while (waiting.length) {
      let thing = waiting.pop();
      if (thing instanceof PDFRef) {
        if (used.has(thing)) continue;
        used.add(thing);
        thing = doc.context.lookup(thing);
      }
      const dict = thing instanceof PDFStream ? thing.dict : thing;
      if (dict instanceof PDFDict) {
        visit(dict, dict === thing ? null : thing);
        for (const [, value] of dict.entries()) waiting.push(value);
      } else if (thing instanceof PDFArray) {
        for (const value of thing.asArray()) waiting.push(value);
      } else if (thing instanceof PDFInvalidObject) {
        // The library couldn't read it and keeps it as it is, so what it mentions must stay.
        const text = new TextDecoder("latin1").decode(thing.data);
        for (const [, number, version] of text.matchAll(/(\d+)\s+(\d+)\s+R\b/g)) waiting.push(PDFRef.of(Number(number), Number(version)));
      }
    }
    return used;
  }

  // The library saves every object, also those that nothing mentions anymore.
  function removeUnused(Lib, doc) {
    const used = visitAll(Lib, doc, function () {});
    for (const [ref] of doc.context.enumerateIndirectObjects()) if (!used.has(ref)) doc.context.delete(ref);
  }

  // Pages and pictures can have their own details: "Metadata" says who made them and when, and
  // in "PieceInfo" programs such as Illustrator keep their own data, even the whole drawing.
  function removeProgramData(Lib, doc) {
    const { PDFName, PDFStream, PDFDict } = Lib;
    const name = PDFName.of;
    visitAll(Lib, doc, function (dict) {
      // A font or image could have the name "Metadata" too, so check what it is.
      const data = dict.lookup(name("Metadata"));
      if (data instanceof PDFStream && data.dict.lookup(name("Subtype")) === name("XML")) dict.delete(name("Metadata"));
      if (dict.lookup(name("PieceInfo")) instanceof PDFDict) dict.delete(name("PieceInfo"));
      dict.delete(name("LastModified"));
    });
  }

  // A file can also be attached to a single page or picture ("AF"). Those of the whole document aren't copied at
  // all. A paper clip on a page is something else: it can be seen, so it stays, like a comment.
  function removePageFiles(Lib, doc) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    visitAll(Lib, doc, function (dict) {
      const files = dict.lookup(PDFName.of("AF"));
      const first = files instanceof PDFArray && files.size() ? files.lookup(0) : files;
      // A font or image could have the name "AF" too.
      if (first instanceof PDFDict && first.has(PDFName.of("EF"))) dict.delete(PDFName.of("AF"));
    });
  }

  // Many programs put photos into a PDF as they are, with the place and time they were taken.
  // The pictures themselves stay exactly the same.
  function cleanPhotos(Lib, doc) {
    visitAll(Lib, doc, function (dict, stream) {
      const jpg = stream && readJpg(Lib, stream);
      if (!jpg) return;
      const clean = window.ImageWork.cleanJpg(jpg);
      if (clean === jpg) return;
      const [filters, settings] = readFilters(Lib, dict);
      stream.updateContents(clean);
      dict.set(Lib.PDFName.of("Filter"), filters.pop());
      const last = settings[filters.length];
      if (last instanceof Lib.PDFDict) dict.set(Lib.PDFName.of("DecodeParms"), last);
      else dict.delete(Lib.PDFName.of("DecodeParms"));
    });
  }

  // How a stream is packed: a list of filters, and the settings of each.
  function readFilters(Lib, dict) {
    return ["Filter", "DecodeParms"].map(function (key) {
      const value = dict.lookup(Lib.PDFName.of(key));
      if (!(value instanceof Lib.PDFArray)) return value ? [value] : [];
      return value.asArray().map(function (item) { return dict.context.lookup(item); });
    });
  }

  // Gives the bytes of a JPG, or null for any other stream. It can be packed once more.
  function readJpg(Lib, stream) {
    const { PDFName, PDFRawStream } = Lib;
    const [filters, settings] = readFilters(Lib, stream.dict);
    if (!(stream instanceof PDFRawStream) || filters.pop() !== PDFName.of("DCTDecode")) return null;
    if (!filters.length) return stream.getContents();
    try {
      const context = stream.dict.context;
      const outer = context.obj({ Filter: filters, DecodeParms: filters.map(function (_, i) { return settings[i]; }) });
      return Lib.decodePDFRawStream(PDFRawStream.of(outer, stream.getContents())).decode();
    } catch (error) {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Steps. A page is drawn by a list of steps, each with its values before it: "1 0 0 1 50 50 cm /Photo Do".
  // ---------------------------------------------------------------------------

  // The library has parseContentStream() for this, but it never ends when a page has a bracket that nothing belongs to.
  // This one goes on after any mistake.

  const BLANK = 1, SIGN = 2; // everything else belongs to a word
  const KINDS = new Uint8Array(256);
  for (const code of [0, 9, 10, 12, 13, 32]) KINDS[code] = BLANK;
  for (const sign of "()<>[]{}/%") KINDS[sign.charCodeAt(0)] = SIGN;

  // Calls visit(name, values, at) for every step, with the place where its name starts. Of the values, numbers stay
  // numbers, and names have their "/". All others are null. A ")" that nothing belongs to counts as a step too: some
  // programs, such as Firefox, don't draw anything after it.
  function readSteps(bytes, visit) {
    const text = Array.from({ length: Math.ceil(bytes.length / 8192) }, function (_, i) {
      return String.fromCharCode(...bytes.subarray(i * 8192, (i + 1) * 8192));
    }).join("");
    const end = bytes.length;
    let at = 0, values = [];
    const skipWord = function () { while (at < end && !KINDS[bytes[at]]) at++; };
    while (at < end) {
      const from = at, sign = text[at];
      if (KINDS[bytes[at]] === BLANK) {
        at++;
      } else if (sign === "%") { // a remark, up to the end of the line
        while (at < end && bytes[at] !== 10 && bytes[at] !== 13) at++;
      } else if (sign === "(") { // text, which can have brackets in it
        let depth = 0;
        do {
          if (text[at] === "\\") at++;
          else if (text[at] === "(") depth++;
          else if (text[at] === ")") depth--;
          at++;
        } while (at < end && depth);
        values.push(null);
      } else if (sign === "<" && text[at + 1] !== "<") { // text or data, as numbers
        at = text.indexOf(">", at) + 1 || end;
        values.push(null);
      } else if (sign === "/") {
        at++;
        skipWord();
        values.push(text.slice(from, at));
      } else if (KINDS[bytes[at]] === SIGN) { // lists, and signs that nothing belongs to
        if (sign === ")") visit(sign, [], at);
        at += text[at + 1] === sign && "<>".includes(sign) ? 2 : 1;
      } else {
        skipWord();
        const word = text.slice(from, at);
        if (/^[-+.\d]/.test(word)) {
          values.push(parseFloat(word) || 0);
          continue;
        }
        visit(word, values, from);
        values = [];
        if (word === "ID") at = findPictureEnd(text, at);
      }
    }
  }

  // A small picture can be between the steps. Its data can have the word for its end in it by chance, so what comes
  // after it must look like steps again.
  function findPictureEnd(text, from) {
    const ends = /EI(?=[\0\t\n\f\r ][\t\n\f\r -~]{0,12}|$)/g;
    ends.lastIndex = from;
    for (let found; (found = ends.exec(text));) {
      const after = text.slice(found.index + 2, found.index + 14);
      if (/^[\0\t\n\f\r -~]*$/.test(after)) return found.index;
    }
    return text.length;
  }

  // The steps of a page as one list of bytes. A page can have them in several parts.
  function joinStreams(Lib, streams) {
    const parts = streams.map(function (stream) { return Lib.decodePDFRawStream(stream).decode(); });
    const all = new Uint8Array(parts.reduce(function (sum, part) { return sum + part.length + 1; }, 0)).fill(32);
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length + 1;
    }
    return all;
  }

  // ---------------------------------------------------------------------------
  // 6. ZIP
  // ---------------------------------------------------------------------------

  // Puts files in one ZIP file, and gives it as a Blob. Each file is [name, bytes or Blob], and every
  // name is different. PDFs and photos are compressed inside already, so this doesn't try to make
  // them smaller.
  //
  // The library needs all files in memory at once, too much for many photos on a phone. So it makes
  // a ZIP of each one, and this puts them together. A ZIP has its files first, then a list that says
  // where each one is, and then the length of the list.
  async function makeZip(files) {
    const fflate = await load("lib/fflate.js", "fflate");
    const END = 22; // bytes
    const parts = [], list = [];
    let length = 0, listed = 0, end = new Uint8Array(END);
    for (const [name, content] of files) {
      const zip = fflate.zipSync({ [name]: new Uint8Array(await new Blob([content]).arrayBuffer()) }, { level: 0 });
      end = zip.slice(-END);
      const start = new DataView(end.buffer).getUint32(16, true);
      const entry = zip.slice(start, -END);
      new DataView(entry.buffer).setUint32(42, length, true);
      parts.push(new Blob([zip.subarray(0, start)])); // the browser can move this out of memory
      list.push(entry);
      length += start;
      listed += entry.length;
    }
    // Longer ones are written in another way, which not all programs can open.
    if (length + listed > 0xffffffff || files.length > 0xffff) throw problem("tooLarge");
    const view = new DataView(end.buffer);
    for (const at of [8, 10]) view.setUint16(at, files.length, true);
    view.setUint32(12, listed, true);
    view.setUint32(16, length, true);
    return new Blob([...parts, ...list, end], { type: "application/zip" });
  }

  window.PdfWork = {
    load, loadLibrary, openPdf, plainPassword, joinPdfs, takePages, makeZip, problem, pause,
    // For pdf-details.js, compress-work.js and numbers-work.js. The first argument of most is the library.
    tools: { itemsOn, readNames, isSignature, makeStamp, visitAll, removeUnused, removeProgramData, cleanPhotos, readFilters, readJpg, readSteps, joinStreams, dropExceptions },
  };
})();
