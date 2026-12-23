// PDF Toolbox: the work on the PDFs themselves. No interface code here.
//
// 1. Library   loading lib/pdf-lib.min.js the first time it's needed
// 2. Opening   reading a PDF, and finding what the user should know about it
// 3. Joining   making one PDF out of several
//
// The library's own copyPages() copies what a page looks like, but breaks links between
// pages and drops bookmarks, form fields and layers. joinPdfs() keeps them.

(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. Library
  // ---------------------------------------------------------------------------

  let library = null;

  // Gives the library, and loads it the first time. A failed load can be tried again.
  function loadLibrary() {
    if (!library) {
      library = new Promise(function (done, failed) {
        const script = document.createElement("script");
        script.src = "lib/pdf-lib.min.js";
        script.onload = function () { done(window.PDFLib); };
        script.onerror = function () {
          library = null;
          script.remove();
          failed(problem("noLibrary"));
        };
        document.head.append(script);
      });
    }
    return library;
  }

  // An error with a code. The interface turns the code into words.
  function problem(code) {
    const error = new Error(code);
    error.code = code;
    return error;
  }

  // ---------------------------------------------------------------------------
  // 2. Opening
  // ---------------------------------------------------------------------------

  // Gives { doc, pages, notes }: the open PDF, the size of each page as it's seen, and codes
  // for what the user should know. Otherwise fails with one of these codes:
  // "noLibrary", "notPdf", "damaged", "locked" or "wrongPassword".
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
      if (error.message === "Password incorrect") throw problem(password ? "wrongPassword" : "locked");
      throw problem("damaged");
    }

    let pages, notes;
    try {
      pages = doc.getPages().map(pageShape);
      notes = findNotes(Lib, doc);
    } catch (error) {
      throw problem("damaged");
    }
    if (!pages.length) throw problem("damaged");
    return { doc, pages, notes };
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
  // 3. Joining
  // ---------------------------------------------------------------------------

  // Joins open PDFs, in order, and gives the bytes of the new one. onStep(i) is called before
  // file i is added, and once more, with docs.length, before the result is put together.
  async function joinPdfs(docs, onStep) {
    const Lib = await loadLibrary();
    const { PDFDocument, PDFObjectCopier, PDFPage } = Lib;
    // No title, author or dates: the result says nothing its pages don't.
    const out = await PDFDocument.create({ updateMetadata: false });
    const bookmarks = [];
    const forms = [];
    const layers = [];

    for (let i = 0; i < docs.length; i++) {
      await onStep(i);
      const doc = docs[i];
      const copier = PDFObjectCopier.for(doc.context, out.context);

      // Tell the copier where every page will be before copying any of them. Links and
      // bookmarks then point to the new pages, not to hidden copies of the old ones.
      // traversedObjects is internal to the library: check this when updating it.
      const pages = doc.getPages();
      for (const page of pages) copier.traversedObjects.set(page.ref, out.context.nextRef());
      const findTarget = targetFinder(Lib, doc);
      for (const page of pages) {
        const ref = copier.traversedObjects.get(page.ref);
        const node = copier.copy(page.node);
        out.context.assign(ref, node);
        out.addPage(PDFPage.of(node, ref, out));
        fixAnnotations(Lib, node, copier, findTarget);
      }

      bookmarks.push(...copyBookmarks(Lib, doc, copier, findTarget));
      forms.push(copyForm(Lib, doc, copier));
      layers.push(copyLayers(Lib, doc, copier));
    }

    addBookmarks(Lib, out, bookmarks);
    addForms(Lib, out, forms.filter(Boolean));
    addLayers(Lib, out, layers.filter(Boolean));

    await onStep(docs.length);
    return out.save({ useObjectStreams: true, updateFieldAppearances: false, objectsPerTick: 1500 });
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
      const names = doc.catalog.lookup(PDFName.of("Names"));
      const branches = [names instanceof PDFDict && names.lookup(PDFName.of("Dests"))];
      const seen = new Set();
      while (branches.length) {
        const branch = branches.pop();
        if (!(branch instanceof PDFDict) || seen.has(branch)) continue;
        seen.add(branch);
        const pairs = branch.lookup(PDFName.of("Names"));
        if (pairs instanceof PDFArray) {
          for (let i = 0; i + 1 < pairs.size(); i += 2) {
            const name = pairs.lookup(i);
            if (isText(name)) targets.set(name.decodeText(), pairs.lookup(i + 1));
          }
        }
        const kids = branch.lookup(PDFName.of("Kids"));
        if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) branches.push(kids.lookup(i));
      }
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

  // Replaces named targets in "holder", a copied link or bookmark.
  function fixTarget(Lib, holder, copier, findTarget) {
    const { PDFName, PDFDict, PDFArray } = Lib;
    const fix = function (dict, key) {
      const value = dict.lookup(key);
      if (!value || value instanceof PDFArray) return;
      const target = findTarget(value);
      if (target) dict.set(key, copier.copy(target));
    };
    fix(holder, PDFName.of("Dest"));
    const action = holder.lookup(PDFName.of("A"));
    if (action instanceof PDFDict && action.lookup(PDFName.of("S")) === PDFName.of("GoTo")) {
      fix(action, PDFName.of("D"));
    }
  }

  // "Annotations" are what lies on top of a page: links, comments, form fields, signatures.
  function fixAnnotations(Lib, page, copier, findTarget) {
    const { PDFName, PDFDict, PDFRef } = Lib;
    const annotations = page.Annots();
    if (!annotations) return;
    for (let i = 0; i < annotations.size(); i++) {
      const item = annotations.lookup(i);
      if (!(item instanceof PDFDict)) continue;
      fixTarget(Lib, item, copier, findTarget);

      // A signature is only valid in the PDF that was signed. Keep how it looks, as a stamp,
      // and drop the signature data.
      if (item.lookup(PDFName.of("Subtype")) === PDFName.of("Widget") && isSignature(Lib, item)) {
        const parent = item.lookup(PDFName.of("Parent"));
        for (const holder of [item, parent]) {
          if (!(holder instanceof PDFDict)) continue;
          const data = holder.get(PDFName.of("V"));
          if (data instanceof PDFRef) page.context.delete(data);
          holder.delete(PDFName.of("V"));
        }
        for (const key of ["FT", "T", "Ff", "Lock", "SV", "MK", "Parent"]) item.delete(PDFName.of(key));
        item.set(PDFName.of("Subtype"), PDFName.of("Stamp"));
      }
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
  function copyBookmarks(Lib, doc, copier, findTarget) {
    const { PDFName, PDFDict, PDFNumber } = Lib;
    const seen = new Set();

    function copyLevel(parent) {
      const level = [];
      let old = parent.lookup(PDFName.of("First"));
      while (old instanceof PDFDict && !seen.has(old)) {
        seen.add(old);
        const item = copier.dest.obj({});
        for (const key of ["Title", "Dest", "A", "C", "F"]) {
          const value = old.get(PDFName.of(key));
          if (value) item.set(PDFName.of(key), copier.copy(value));
        }
        fixTarget(Lib, item, copier, findTarget);
        const count = old.lookup(PDFName.of("Count"));
        level.push({ item, kids: copyLevel(old), open: count instanceof PDFNumber && count.asNumber() > 0 });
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
      if (field instanceof PDFDict && !isSignature(Lib, field)) refs.push(copier.copy(fields.get(i)));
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

  window.PdfWork = { loadLibrary, openPdf, joinPdfs };
})();
